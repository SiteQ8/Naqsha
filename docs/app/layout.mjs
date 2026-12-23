// Lay out a graph as layers, the way a person draws an architecture: sources on
// one side, what they depend on flowing to the other, related things lined up so
// the arrows read cleanly. This is a compact layered layout in the spirit of the
// Sugiyama method: break cycles, assign each node to a layer by its longest path,
// order nodes within a layer to reduce crossings, then place and route.
//
// Pure module. Deterministic: the same source always produces the same drawing.

const CHAR_W = 7.3;
const PAD_X = 30;
const MIN_W = 92;
const MAX_W = 264;
const NODE_H = 48;
const LAYER_GAP = 78;
const NODE_GAP = 28;
const MARGIN = 40;
// a frame stands this far from the nodes in it, its name has a line of its own above them, and two frames keep this much apart
const FRAME = 18, NAME = 14, APART = 16;
// the dot a state machine starts from: how far it stands from its state, and its radius
export const START = { gap: 26, r: 6 };

function nodeWidth(label) {
  return Math.max(MIN_W, Math.min(MAX_W, Math.round(label.length * CHAR_W + PAD_X)));
}

function breakCycles(ids, out) {
  // DFS, marking edges that point back to a node still on the stack. Those are
  // reversed for the purpose of layering so the graph becomes acyclic.
  const state = {}; // 0 unvisited, 1 on stack, 2 done
  const back = new Set();
  ids.forEach((id) => (state[id] = 0));
  const visit = (u) => {
    state[u] = 1;
    for (const v of out[u] || []) {
      if (state[v] === 1) back.add(u + "\u0000" + v);
      else if (state[v] === 0) visit(v);
    }
    state[u] = 2;
  };
  for (const id of ids) if (state[id] === 0) visit(id);
  return back;
}

function assignLayers(ids, edges, back) {
  const preds = {};
  const succ = {};
  ids.forEach((id) => { preds[id] = []; succ[id] = []; });
  for (const e of edges) {
    let a = e.from, b = e.to;
    if (a === b) continue; // self loops do not constrain layering
    if (back.has(a + "\u0000" + b)) { const t = a; a = b; b = t; } // reversed
    succ[a].push(b);
    preds[b].push(a);
  }
  // Kahn topological order on the acyclic graph
  const indeg = {};
  ids.forEach((id) => (indeg[id] = preds[id].length));
  const queue = ids.filter((id) => indeg[id] === 0);
  const order = [];
  while (queue.length) {
    const u = queue.shift();
    order.push(u);
    for (const v of succ[u]) { indeg[v]--; if (indeg[v] === 0) queue.push(v); }
  }
  // any leftover from a residual cycle: append so nothing is lost
  for (const id of ids) if (!order.includes(id)) order.push(id);

  const layer = {};
  ids.forEach((id) => (layer[id] = 0));
  for (const u of order) {
    for (const v of succ[u]) layer[v] = Math.max(layer[v], layer[u] + 1);
  }
  // a node nothing points to stands right before the first one it serves, not at the far end of the drawing
  for (const id of ids) if (!preds[id].length && succ[id].length) layer[id] = Math.max(0, Math.min(...succ[id].map((v) => layer[v])) - 1);
  return { layer, preds, succ };
}

function orderWithinLayers(layersArr, preds, succ, groupIndex) {
  // barycenter sweeps, biased so nodes in the same group stay adjacent
  const indexOf = {};
  const reindex = () => layersArr.forEach((L) => L.forEach((id, i) => (indexOf[id] = i)));
  reindex();
  const bary = (id, neighbors) => {
    const ns = neighbors[id];
    if (!ns || !ns.length) return indexOf[id];
    let s = 0;
    for (const n of ns) s += indexOf[n];
    return s / ns.length;
  };
  const sortLayer = (L, neighbors) => {
    const keyed = L.map((id) => ({
      id,
      g: groupIndex[id] != null ? groupIndex[id] : 999,
      b: bary(id, neighbors),
    }));
    keyed.sort((p, q) => (p.g - q.g) || (p.b - q.b));
    return keyed.map((k) => k.id);
  };
  for (let pass = 0; pass < 4; pass++) {
    // each layer is sorted by where its neighbours stand now, not where they stood before this pass
    for (let k = 1; k < layersArr.length; k++) { layersArr[k] = sortLayer(layersArr[k], preds); reindex(); }
    for (let k = layersArr.length - 2; k >= 0; k--) { layersArr[k] = sortLayer(layersArr[k], succ); reindex(); }
  }
  return layersArr;
}

// twenty one points along a curve
function along([x0, y0, x1, y1, x2, y2, x3, y3]) {
  const out = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20, u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    out.push([k[0] * x0 + k[1] * x1 + k[2] * x2 + k[3] * x3, k[0] * y0 + k[1] * y1 + k[2] * y2 + k[3] * y3]);
  }
  return out;
}

// where the control points go for the middle of a curve to pass at `at`
const bend = (at, from, to) => (at - (from + to) / 8) / 0.75;

// One edge as a curve. Going forward it runs straight from side to side, and arches over the layers in between when a
// node stands in its way. Going back it passes under everything between its two ends, or to the right of it when the
// drawing runs down the page.
function route(a, b, label, nodes, horizontal, tracks, frames) {
  if (a === b) {
    const r = 18, x = a.x + a.w;
    return { pts: [x, a.cy - 8, x + r * 2, a.cy - 8 - r, x + r * 2, a.cy + 8 + r, x, a.cy + 8], mx: x + r * 1.5 + 6 + label.length * 3.4, my: a.cy, back: true };
  }
  const forward = horizontal ? b.x >= a.x + a.w : b.y >= a.y + a.h;
  // u is the axis the layers follow and v the one across them
  const box = (n) => (horizontal ? { u0: n.x, u1: n.x + n.w, v0: n.y, v1: n.y + n.h, u: n.cx, v: n.cy } : { u0: n.y, u1: n.y + n.h, v0: n.x, v1: n.x + n.w, u: n.cy, v: n.cx });
  const A = box(a), B = box(b), start = A.u1, end = forward ? B.u0 : B.u1, turn = forward ? -1 : 1;
  const off = Math.max(30, Math.abs(end - start) * 0.45), room = horizontal ? 24 : 20 + label.length * 3.4;
  const make = (p) => {
    const pts = horizontal ? p : [p[1], p[0], p[3], p[2], p[5], p[4], p[7], p[6]], m = along(pts)[10];
    return { pts, mx: m[0], my: m[1], back: !forward };
  };
  // an arch uses the side of a box that faces it, unless another box of the same layer stands there
  const arch = (from, side) => {
    // two arches over the same stretch keep to tracks of their own
    const u0 = Math.min(A.u, B.u), u1 = Math.max(A.u, B.u), step = horizontal ? 22 : 16 + label.length * 6.8;
    let at = from;
    while (tracks.some((t) => t.side === side && t.u0 < u1 && u0 < t.u1 && Math.abs(t.at - at) < step)) at += side * 4;
    const port = (n, N, u, du) => (nodes.some((m) => m !== n && m.layer === n.layer && (side > 0 ? box(m).v0 >= N.v1 : box(m).v1 <= N.v0))
      ? { u, v: N.v, du } : { u: N.u, v: side > 0 ? N.v1 : N.v0, du: 0 });
    const P = port(a, A, start, off), Q = port(b, B, end, turn * off), c = bend(at, P.v, Q.v);
    return { ...make([P.u, P.v, P.u + P.du, c, Q.u + Q.du, c, Q.u, Q.v]), track: { side, u0, u1, at } };
  };
  const hits = (list, pts) => list.filter((n) => along(pts).some(([x, y]) => x > n.x - 6 && x < n.x + n.w + 6 && y > n.y - 6 && y < n.y + n.h + 6)).length;
  // past a node, and past every frame around it that does not hold both ends, so the arrow leaves the name of the frame alone
  const clear = horizontal ? 13 : 8 + label.length * 3.4, around = (n) => frames.filter((g) => g.holds(n.id) && !(g.holds(a.id) && g.holds(b.id)));
  const lowest = (list) => Math.min(...list.flatMap((n) => [box(n).v0 - room, ...around(n).map((g) => box(g).v0 - clear)]));
  const highest = (list) => Math.max(...list.flatMap((n) => [box(n).v1 + room, ...around(n).map((g) => box(g).v1 + clear)]));
  if (!forward) return arch(highest(nodes.filter((n) => n.layer > b.layer && n.layer < a.layer).concat(a, b)), 1);

  const plain = make([start, A.v, start + off, A.v, end - off, B.v, end, B.v]);
  // the frame of a group neither end belongs to is in the way as well, or the arrow would seem to pass through that group
  const foreign = b.layer - a.layer < 2 ? [] : frames.filter((g) => !g.holds(a.id) && !g.holds(b.id) && box(g).u1 > start && box(g).u0 < end);
  const way = nodes.filter((n) => n.layer > a.layer && n.layer < b.layer).concat(foreign);
  if (!hits(way, plain.pts)) return plain;
  // over or under, whichever meets fewer boxes, then whichever is nearer
  const rest = nodes.filter((n) => n !== a && n !== b).concat(foreign), mid = (A.v + B.v) / 2;
  const [first, second] = [arch(lowest(way.concat(a, b)), -1), arch(highest(way.concat(a, b)), 1)];
  const cost = (r) => hits(rest, r.pts) * 1000 + Math.abs(r.track.at - mid);
  return cost(first) <= cost(second) ? first : second;
}

// The frames of two groups never cover each other, and never a node that is in neither. Inside each group, and then between
// them, every block (a group with all it holds, or a node on its own) moves along its layer until nothing stands in its way.
// A drawing where nothing did is left exactly as it was.
function keepApart({ ir, nodes, framesOf, inside, horizontal, beside }) {
  const range = (b) => (horizontal ? { u0: b.x, u1: b.x + b.w, v0: b.y, v1: b.y + b.h } : { u0: b.y, u1: b.y + b.h, v0: b.x, v1: b.x + b.w });
  const shift = (n, d) => { if (horizontal) { n.y += d; n.cy += d; } else { n.x += d; n.cx += d; } };
  const middle = (b) => b.nodes.reduce((s, n) => s + (horizontal ? n.cy : n.cx), 0) / b.nodes.length;
  const clash = (p, q) => p.u0 < q.u1 && q.u0 < p.u1 && p.v0 < q.v1 + APART && q.v0 < p.v1 + APART;
  const blocksIn = (parent) => {
    const frames = framesOf(() => []);
    return ir.groups.filter((g) => (g.parent || "") === parent && frames[g.id]).map((g) => ({ at: () => range(framesOf(() => [])[g.id]), nodes: nodes.filter((n) => inside(n.id, g.id)) }))
      .concat(nodes.filter((n) => (n.group || "") === parent).map((n) => ({ at: () => range(n), nodes: [n] })));
  };
  if (!ir.groups.length) return;
  const deep = (g) => { let d = 0; for (let cur = g.parent; cur && d < 64; cur = (ir.groups.find((x) => x.id === cur) || {}).parent) d++; return d; };
  const levels = ir.groups.slice().sort((a, b) => deep(b) - deep(a)).map((g) => g.id).concat("");
  let moved = false;
  for (const parent of levels) {
    const done = [];
    for (const b of blocksIn(parent).sort((p, q) => middle(p) - middle(q))) {
      let at = b.at();
      for (let wall, turns = 0; turns < 200 && (wall = done.find((d) => clash(at, d))); turns++) {
        const by = wall.v1 + APART - at.v0;
        b.nodes.forEach((n) => shift(n, by)); at = b.at(); moved = true;
      }
      done.push(at);
    }
  }
  if (!moved) return;
  // a node outside every group, with one neighbour, goes to stand beside it when the place is free
  for (const b of blocksIn("").filter((x) => x.nodes.length === 1 && !x.nodes[0].group)) {
    const n = b.nodes[0], near = beside(n.id); if (near.length !== 1) continue;
    const m = nodes.find((x) => x.id === near[0]), by = horizontal ? m.cy - n.cy : m.cx - n.cx; if (!by) continue;
    shift(n, by);
    if (blocksIn("").some((x) => x.nodes[0] !== n && clash(b.at(), x.at()))) shift(n, -by);
  }
}

// the box that holds a curve and its label
function extent(e) {
  const at = along(e.pts), xs = at.map((p) => p[0]), ys = at.map((p) => p[1]);
  if (e.label) { const w = e.label.length * 3.4 + 5; xs.push(e.mx - w, e.mx + w); ys.push(e.my - 9, e.my + 8); }
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

export function layout(ir) {
  const horizontal = ir.direction !== "TB"; // LR by default
  const nodes = ir.nodes.map((n) => ({ ...n, w: nodeWidth(n.label) + (n.shape === "diamond" ? 40 : 0), h: NODE_H }));
  const byId = {};
  nodes.forEach((n) => (byId[n.id] = n));
  const ids = nodes.map((n) => n.id);
  const out = {};
  ids.forEach((id) => (out[id] = []));
  for (const e of ir.edges) if (byId[e.from] && byId[e.to] && e.from !== e.to) out[e.from].push(e.to);

  const groupIndex = {};
  const gi = {}, parentOf = {};
  ir.groups.forEach((g, i) => { gi[g.id] = i; parentOf[g.id] = g.parent || ""; });
  const rootOf = (id) => { let cur = id, hops = 0; while (parentOf[cur] && hops < 64) { cur = parentOf[cur]; hops++; } return cur; };
  nodes.forEach((n) => (groupIndex[n.id] = n.group ? gi[rootOf(n.group)] * 1000 + gi[n.group] : null));

  const back = breakCycles(ids, out);
  const { layer, preds, succ } = assignLayers(ids, ir.edges, back);

  const maxLayer = ids.reduce((m, id) => Math.max(m, layer[id]), 0);
  const layersArr = [];
  for (let k = 0; k <= maxLayer; k++) layersArr.push([]);
  // initial order: stable by declaration
  ids.forEach((id) => layersArr[layer[id]].push(id));
  orderWithinLayers(layersArr, preds, succ, groupIndex);

  // the room a loop from a node to itself takes on its right
  const loop = {};
  for (const e of ir.edges) if (e.from === e.to && byId[e.from]) loop[e.from] = Math.max(loop[e.from] || 0, 34 + (e.label || "").length * 6.8);

  // cross axis size per layer, and the largest so we can center
  const layerCross = layersArr.map((L) => {
    let total = 0;
    for (const id of L) total += (horizontal ? byId[id].h : byId[id].w + (loop[id] || 0)) + NODE_GAP;
    return Math.max(0, total - NODE_GAP);
  });
  const crossMax = Math.max(1, ...layerCross);

  // main axis position per layer (columns for LR, rows for TB)
  const layerMainSize = layersArr.map((L) => {
    let m = 0;
    for (const id of L) m = Math.max(m, horizontal ? byId[id].w : byId[id].h);
    return m;
  });
  // a label stands in the gap between two layers, so a long one widens its gap and some line shows on both sides of it
  const gap = layersArr.map(() => LAYER_GAP);
  if (horizontal) for (const e of ir.edges) {
    const a = layer[e.from], b = layer[e.to];
    if (e.label && Math.abs(a - b) === 1) { const k = Math.min(a, b); gap[k] = Math.max(gap[k], Math.round(e.label.length * 6.8 + 54)); }
  }
  if (horizontal) for (const id of Object.keys(loop)) gap[layer[id]] = Math.max(gap[layer[id]], Math.round(loop[id] + 60));
  const layerMainStart = [];
  let acc = MARGIN;
  for (let k = 0; k <= maxLayer; k++) {
    layerMainStart[k] = acc;
    acc += layerMainSize[k] + gap[k];
  }

  // place nodes
  layersArr.forEach((L, k) => {
    let cross = MARGIN + (crossMax - layerCross[k]) / 2;
    for (const id of L) {
      const n = byId[id];
      if (horizontal) {
        n.x = layerMainStart[k] + (layerMainSize[k] - n.w) / 2;
        n.y = cross;
        cross += n.h + NODE_GAP;
      } else {
        n.y = layerMainStart[k] + (layerMainSize[k] - n.h) / 2;
        n.x = cross;
        cross += n.w + (loop[id] || 0) + NODE_GAP;
      }
      n.cx = n.x + n.w / 2;
      n.cy = n.y + n.h / 2;
      n.layer = k;
    }
  });

  const depthOf = (g) => { let d = 0, cur = parentOf[g.id], hops = 0; while (cur && hops < 64) { d++; cur = parentOf[cur]; hops++; } return d; };
  const inside = (id, g) => { for (let cur = byId[id].group, hops = 0; cur && hops < 64; cur = parentOf[cur], hops++) if (cur === g) return true; return false; };
  // the bounding box of a group's own nodes and its child groups, built from the deepest groups up, so a parent wraps its
  // children with room for every label. The loops between its own nodes belong in the frame as well, with their labels
  const framesOf = (loopsOf) => {
    const boxes = {};
    const ordered = ir.groups.map((g) => ({ g, depth: depthOf(g) })).sort((a, b) => b.depth - a.depth);
    for (const { g, depth } of ordered) {
      const loops = loopsOf(g.id);
      const members = nodes.filter((n) => n.group === g.id).map((m) => ({ x: m.x, y: m.y, w: m.w, h: m.h })).concat(loops);
      const kids = ir.groups.filter((c) => c.parent === g.id && boxes[c.id]).map((c) => boxes[c.id]);
      const all = members.concat(kids);
      if (!all.length) continue;
      const foot = loops.length ? 12 : FRAME;
      const x0 = Math.min(...all.map((m) => m.x)) - FRAME;
      const y0 = Math.min(...all.map((m) => m.y)) - FRAME - NAME;
      const x1 = Math.max(...all.map((m) => m.x + m.w)) + FRAME;
      const y1 = Math.max(...all.map((m) => m.y + m.h)) + foot;
      boxes[g.id] = { ...g, depth, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    return boxes;
  };
  keepApart({ ir, nodes, framesOf, inside, horizontal, beside: (id) => [...new Set(preds[id].concat(succ[id]))] });

  // route the edges, each one a curve of four points
  const edges = ir.edges.filter((e) => byId[e.from] && byId[e.to]).map((e, i) => ({ ...e, id: "e" + i }));
  const span = (e) => Math.abs(layer[e.from] - layer[e.to]), tracks = [];
  const early = Object.values(framesOf(() => [])).map((g) => ({ ...g, holds: (id) => id in byId && inside(id, g.id) }));
  // short ones first, so a long arch passes outside them
  for (const e of [...edges].sort((p, q) => span(p) - span(q))) {
    const { track, ...way } = route(byId[e.from], byId[e.to], e.label || "", nodes, horizontal, tracks, early);
    if (track) tracks.push(track);
    Object.assign(e, way);
  }

  const boxes = framesOf((g) => edges.filter((e) => e.back && inside(e.from, g) && inside(e.to, g)).map(extent));
  // parents first, so children draw on top of them
  const groups = ir.groups.map((g) => boxes[g.id]).filter(Boolean).sort((a, b) => a.depth - b.depth);

  // the canvas is what was drawn and an even margin around it
  const first = byId[ir.initial], reach = START.gap + START.r, wide = 2 * START.r;
  const dot = !first ? [] : horizontal ? { x: first.x - reach, y: first.cy - START.r, w: wide, h: wide } : { x: first.cx - START.r, y: first.y - reach, w: wide, h: wide };
  const all = nodes.concat(groups, edges.map(extent), dot);
  const far = (f, pick) => (all.length ? pick(...all.map(f)) : 0);
  const dx = MARGIN - far((m) => m.x, Math.min), dy = MARGIN - far((m) => m.y, Math.min);
  const Wd = Math.round(far((m) => m.x + m.w, Math.max) + dx + MARGIN), H = Math.round(far((m) => m.y + m.h, Math.max) + dy + MARGIN);
  const r1 = (v) => Math.round(v * 10) / 10;
  for (const n of nodes) { n.x = r1(n.x + dx); n.y = r1(n.y + dy); n.cx = n.x + n.w / 2; n.cy = n.y + n.h / 2; }
  for (const g of groups) { g.x = r1(g.x + dx); g.y = r1(g.y + dy); }
  for (const e of edges) {
    const q = e.pts.map((v, i) => r1(v + (i % 2 ? dy : dx)));
    e.d = `M ${q[0]} ${q[1]} C ${q[2]} ${q[3]}, ${q[4]} ${q[5]}, ${q[6]} ${q[7]}`;
    e.mx = r1(e.mx + dx); e.my = r1(e.my + dy); delete e.pts;
  }

  // adjacency for the viewer (reach tracing)
  const adjOut = {}, adjIn = {};
  ids.forEach((id) => { adjOut[id] = []; adjIn[id] = []; });
  for (const e of ir.edges) {
    if (byId[e.from] && byId[e.to]) { adjOut[e.from].push(e.to); adjIn[e.to].push(e.from); }
  }

  // right to left: mirror the finished left to right layout across the vertical axis,
  // so the reading order suits Arabic, Hebrew, and Persian labels
  if (ir.direction === "RL") mirrorHorizontal(nodes, edges, groups, Wd);

  return {
    title: ir.title,
    direction: ir.direction,
    nodes,
    edges,
    groups,
    width: Wd,
    height: H,
    adj: { out: adjOut, in: adjIn },
  };
}

// mirror every x coordinate across the drawing width, paths included
export function mirrorPath(d, W) {
  let i = 0;
  return d.replace(/-?\d+(?:\.\d+)?/g, (m) => {
    const v = parseFloat(m);
    const out = i % 2 === 0 ? W - v : v;
    i++;
    return String(Math.round(out * 100) / 100);
  });
}

export function mirrorHorizontal(nodes, edges, groups, W) {
  for (const n of nodes) { n.x = W - n.x - n.w; n.cx = n.x + n.w / 2; }
  for (const g of groups) g.x = W - g.x - g.w;
  for (const e of edges) { e.d = mirrorPath(e.d, W); e.mx = W - e.mx; }
}
