import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { parse, validate } from "../docs/app/parse.mjs";
import { layout } from "../docs/app/layout.mjs";
import { renderSVG } from "../docs/app/render.mjs";
import { build, VERSION } from "../docs/app/engine.mjs";

const SRC = `title Shop
direction LR
group core "Core"
node users "Users" shape=actor
node web "Web app"
node api "API" group=core
node db "PostgreSQL" shape=store group=core
edge users -> web "https"
edge web -> api
edge api -> db "sql"`;

test("parse reads all statement kinds", () => {
  const ir = parse(SRC);
  assert.equal(ir.title, "Shop");
  assert.equal(ir.direction, "LR");
  assert.equal(ir.nodes.length, 4);
  assert.equal(ir.edges.length, 3);
  assert.equal(ir.groups.length, 1);
});

test("parse keeps labels, shapes, and groups", () => {
  const ir = parse(SRC);
  const db = ir.nodes.find((n) => n.id === "db");
  assert.equal(db.label, "PostgreSQL");
  assert.equal(db.shape, "store");
  assert.equal(db.group, "core");
  const users = ir.nodes.find((n) => n.id === "users");
  assert.equal(users.shape, "actor");
});

test("parse supports the a -> b shorthand", () => {
  const ir = parse("node a\nnode b\na -> b \"go\"");
  assert.equal(ir.edges.length, 1);
  assert.equal(ir.edges[0].from, "a");
  assert.equal(ir.edges[0].to, "b");
  assert.equal(ir.edges[0].label, "go");
});

test("parse creates nodes referenced only by edges", () => {
  const ir = parse("edge a -> b");
  assert.equal(ir.nodes.length, 2);
  assert.deepEqual(ir.nodes.map((n) => n.id).sort(), ["a", "b"]);
});

test("parse ignores comments and blank lines", () => {
  const ir = parse("# comment\n\nnode a \"A\"  # trailing\n");
  assert.equal(ir.nodes.length, 1);
  assert.equal(ir.nodes[0].label, "A");
});

test("parse rejects unknown statements", () => {
  assert.throws(() => parse("banana x"), /unknown statement/);
});

test("parse drops group references that were never declared", () => {
  const ir = parse('node a "A" group=ghost');
  assert.equal(ir.nodes[0].group, "");
});

test("unknown shapes fall back to box", () => {
  const ir = parse('node a "A" shape=hexagon');
  assert.equal(ir.nodes[0].shape, "box");
});

test("validate flags edges to unknown nodes", () => {
  const ir = { nodes: [{ id: "a" }], edges: [{ from: "a", to: "z" }], groups: [] };
  const problems = validate(ir);
  assert.ok(problems.some((p) => p.includes("z")));
});

test("layout assigns sources to layer 0 and flows forward", () => {
  const m = layout(parse(SRC));
  const byId = Object.fromEntries(m.nodes.map((n) => [n.id, n]));
  assert.equal(byId.users.layer, 0);
  assert.ok(byId.web.layer > byId.users.layer);
  assert.ok(byId.api.layer > byId.web.layer);
  assert.ok(byId.db.layer > byId.api.layer);
});

test("layout is deterministic", () => {
  const a = layout(parse(SRC));
  const b = layout(parse(SRC));
  assert.deepEqual(a.nodes.map((n) => [n.id, n.x, n.y]), b.nodes.map((n) => [n.id, n.x, n.y]));
  assert.equal(a.width, b.width);
});

test("layout tolerates cycles without hanging or dropping nodes", () => {
  const ir = parse("edge a -> b\nedge b -> c\nedge c -> a");
  const m = layout(ir);
  assert.equal(m.nodes.length, 3);
  assert.ok(m.nodes.every((n) => typeof n.x === "number" && typeof n.y === "number"));
});

test("layout builds group boxes around members", () => {
  const m = layout(parse(SRC));
  assert.equal(m.groups.length, 1);
  const g = m.groups[0];
  assert.ok(g.w > 0 && g.h > 0);
});

test("layout builds adjacency in both directions", () => {
  const m = layout(parse(SRC));
  assert.deepEqual(m.adj.out.web, ["api"]);
  assert.deepEqual(m.adj.in.api, ["web"]);
});

test("TB direction swaps the main axis", () => {
  const lr = layout(parse(SRC));
  const tb = layout(parse(SRC.replace("direction LR", "direction TB")));
  // in TB the canvas is taller than wide relative to LR
  assert.ok(tb.height > lr.height * 0.9);
});

test("render produces SVG with node and edge data attributes", () => {
  const m = layout(parse(SRC));
  const svg = renderSVG(m);
  assert.ok(svg.startsWith("<svg"));
  assert.ok(svg.includes('data-node="db"'));
  assert.ok(svg.includes('data-from="web"'));
  assert.ok(svg.includes("nq-viewport"));
  const nodeCount = (svg.match(/class="nq-node"/g) || []).length;
  assert.equal(nodeCount, 4);
});

test("render escapes angle brackets in labels", () => {
  const m = layout(parse('node a "<script>"'));
  const svg = renderSVG(m);
  assert.ok(!svg.includes("<script>"));
  assert.ok(svg.includes("&lt;script&gt;"));
});

test("build returns ir, model, and svg together", () => {
  const { ir, model, svg } = build(SRC);
  assert.equal(ir.nodes.length, 4);
  assert.equal(model.nodes.length, 4);
  assert.ok(svg.includes("<svg"));
});

test("version is exported", () => {
  assert.match(VERSION, /^\d+\.\d+\.\d+$/);
  assert.equal(VERSION, JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).version);
});

test("RL direction mirrors the LR layout across the width", () => {
  const lr = layout(parse(SRC));
  const rl = layout(parse(SRC.replace("direction LR", "direction RL")));
  assert.equal(rl.direction, "RL");
  assert.equal(rl.width, lr.width);
  for (const n of lr.nodes) {
    const m = rl.nodes.find((x) => x.id === n.id);
    assert.ok(Math.abs(m.x - (lr.width - n.x - n.w)) < 0.01, "node " + n.id + " mirrored");
    assert.equal(m.y, n.y);
  }
  const first = lr.nodes[0], firstRl = rl.nodes.find((x) => x.id === first.id);
  assert.ok(firstRl.x > first.x, "the first layer sits on the right in RL");
});

test("nested groups: a parent wraps its children, draws first, and keeps siblings together", () => {
  const src = 'direction LR\ngroup souq "Souq"\ngroup field "Field" parent=souq\ngroup edge "Edge" parent=souq\ngroup cloud "Cloud"\nnode s "Sensor" group=field\nnode g "Gateway" group=field\nnode e "Edge node" group=edge\nnode p "Platform" group=cloud\nedge s -> g\nedge g -> e\nedge e -> p';
  const m = layout(parse(src));
  const box = (id) => m.groups.find((x) => x.id === id);
  const souq = box("souq"), field = box("field"), edge = box("edge");
  assert.ok(souq && field && edge, "all three boxes exist");
  for (const c of [field, edge]) assert.ok(c.x >= souq.x && c.y >= souq.y && c.x + c.w <= souq.x + souq.w && c.y + c.h <= souq.y + souq.h, "child inside parent");
  assert.ok(field.y - souq.y >= 14, "room for the parent's label above the children");
  assert.equal(m.groups[0].id, "souq", "the parent is drawn first");
  assert.equal(parse('group a "A" parent=zzz').groups[0].parent, "", "an unknown parent is dropped");
  assert.equal(parse('group a "A" parent=b\ngroup b "B" parent=a').groups[0].parent === "" || parse('group a "A" parent=b\ngroup b "B" parent=a').groups[1].parent === "", true, "a cycle is broken");
});

// the points of a drawn curve, to ask what it passes behind
function curve(d) {
  const [a, b, c, e, f, g, h, i] = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
  return Array.from({ length: 41 }, (_, k) => {
    const t = k / 40, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return [w[0] * a + w[1] * c + w[2] * f + w[3] * h, w[0] * b + w[1] * e + w[2] * g + w[3] * i];
  });
}
const behind = (m, e) => m.nodes.filter((n) => n.id !== e.from && n.id !== e.to && curve(e.d).some(([x, y]) => x > n.x && x < n.x + n.w && y > n.y && y < n.y + n.h));

test("no arrow of the examples runs behind a node", () => {
  for (const f of ["payments", "cicd", "order", "system-v1", "system-v2"]) {
    const { ir, model } = build(fs.readFileSync(new URL(`../examples/${f}.naqsha`, import.meta.url), "utf8"));
    for (const e of model.edges) assert.deepEqual(behind(model, e).map((n) => n.id), [], `${ir.title}: ${e.from} -> ${e.to}`);
  }
});

test("a long arrow goes around the node in its way, in each direction", () => {
  for (const dir of ["LR", "RL", "TB"]) {
    const m = layout(parse(`direction ${dir}\nedge a -> b\nedge b -> c\nedge a -> c "past"`));
    assert.deepEqual(behind(m, m.edges[2]), [], dir);
  }
});

test("two loops over the same stretch keep apart, and their labels with them", () => {
  const m = layout(parse('edge a -> b\nedge b -> c\nedge c -> d\nedge c -> a "one"\nedge d -> a "two"'));
  assert.ok(Math.abs(m.edges[3].my - m.edges[4].my) >= 18);
});

test("a group's frame holds the loop between its nodes, label included", () => {
  const m = layout(parse('group g "G"\nnode a "A" group=g\nnode b "B" group=g\nedge a -> b\nedge b -> a "retry"'));
  const g = m.groups[0], back = m.edges[1];
  assert.ok(back.my + 9 < g.y + g.h);
  assert.ok(curve(back.d).every(([x, y]) => x > g.x && x < g.x + g.w && y > g.y && y < g.y + g.h));
});

test("a node nothing points to stands beside what it serves", () => {
  const m = layout(parse("edge a -> b\nedge b -> c\nedge c -> d\nedge side -> d"));
  const at = Object.fromEntries(m.nodes.map((n) => [n.id, n.layer]));
  assert.equal(at.a, 0);
  assert.equal(at.side, at.c);
});

test("two ways through a system do not cross when they need not", () => {
  const m = layout(parse(`customer -> site
admin -> panel
site -> orders
orders -> db
panel -> db
site -> db
site -> pay`));
  const at = Object.fromEntries(m.nodes.map((n) => [n.id, n]));
  assert.equal(Math.sign(at.customer.cy - at.admin.cy), Math.sign(at.site.cy - at.panel.cy));
});

const ZONES = `group dmz "DMZ"
group staff "Staff network"
group app "Applications"
group data "Data"
node applicant "Applicant" shape=actor
node waf "Web firewall" group=dmz
node portal "Portal" group=dmz
node clerk "Clerk" shape=actor
node office "Staff system" group=staff
node service "Licence service" group=app
node db "Register" group=data shape=store
node files "Documents" group=data shape=store
applicant -> waf "443"
waf -> portal "443"
clerk -> office "443"
portal -> service "8443"
office -> service "8443"
service -> db "5432"
service -> files "443"`;
const apart = (p, q, gap = 0) => p.x + p.w + gap <= q.x || q.x + q.w + gap <= p.x || p.y + p.h + gap <= q.y || q.y + q.h + gap <= p.y;

test("two frames never cover each other, nor a node of neither, in each direction", () => {
  for (const direction of ["LR", "RL", "TB"]) {
    const m = layout(parse(ZONES + "\ndirection " + direction));
    m.groups.forEach((g, i) => {
      for (const o of m.groups.slice(i + 1)) assert.ok(apart(g, o), `${direction}: ${g.id} covers ${o.id}`);
      for (const n of m.nodes) if (n.group !== g.id) assert.ok(apart(g, n), `${direction}: ${g.id} covers ${n.id}`);
    });
    m.nodes.forEach((n, i) => { for (const o of m.nodes.slice(i + 1)) assert.ok(apart(n, o), `${direction}: ${n.id} covers ${o.id}`); });
  }
});

test("frames inside one frame keep apart as well, and the parent still holds them", () => {
  const m = layout(parse('group all "All"\ngroup a "A" parent=all\ngroup b "B" parent=all\nnode s "S"\nnode a1 "A1" group=a\nnode a2 "A2" group=a\nnode b1 "B1" group=b\nnode t "T" group=all\ns -> a1\ns -> b1\na1 -> a2\na2 -> t\nb1 -> t'));
  const g = (id) => m.groups.find((x) => x.id === id), all = g("all");
  assert.ok(apart(g("a"), g("b")));
  for (const id of ["a", "b"]) assert.ok(all.x < g(id).x && all.y < g(id).y && all.x + all.w > g(id).x + g(id).w && all.y + all.h > g(id).y + g(id).h);
});

test("nodes that share a frame keep the usual distance, only frames are pushed apart", () => {
  const m = layout(parse(fs.readFileSync(new URL("../examples/payments.naqsha", import.meta.url), "utf8")));
  const y = (id) => m.nodes.find((n) => n.id === id).y;
  assert.equal(y("orders") - y("auth"), 48 + 28);
  assert.equal(y("cache") - y("db"), 48 + 28);
  const z = layout(parse(ZONES)), at = (id) => z.nodes.find((n) => n.id === id);
  assert.equal(at("files").y - at("db").y, 48 + 28);
  assert.equal(at("clerk").cy, at("office").cy, "a node outside the frames stands beside its only neighbour");
});

test("a long arrow goes around the frame of a group it has no end in", () => {
  const m = layout(parse(ZONES + '\ndirection LR\noffice -> db "5432"'));
  const e = m.edges.find((x) => x.from === "office" && x.to === "db"), wall = m.groups.find((g) => g.id === "app");
  const [x0, y0, x1, y1, x2, y2, x3, y3] = e.d.match(/-?\d+(?:\.\d+)?/g).map(Number);
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    const x = k[0] * x0 + k[1] * x1 + k[2] * x2 + k[3] * x3, y = k[0] * y0 + k[1] * y1 + k[2] * y2 + k[3] * y3;
    assert.ok(x < wall.x || x > wall.x + wall.w || y < wall.y || y > wall.y + wall.h, `the arrow runs through ${wall.id} at ${x.toFixed()}, ${y.toFixed()}`);
  }
});

test("the name of a frame stands where the reading begins, above the arrows", () => {
  for (const [direction, anchor] of [["LR", null], ["RL", "end"]]) {
    const { model, svg } = build(ZONES + "\ndirection " + direction), g = model.groups.find((x) => x.id === "dmz");
    const t = svg.match(/<text class="nq-group-label"[^>]* x="([\d.]+)"[^>]*>DMZ</);
    assert.equal(Number(t[1]), direction === "RL" ? g.x + g.w - 12 : g.x + 12);
    assert.equal(/text-anchor="end"/.test(t[0]), anchor === "end");
    assert.ok(svg.lastIndexOf("nq-edge-path") < svg.indexOf("nq-group-label"));
  }
});

test("an arrow that passes over a node in a frame passes outside the frame, where its name is not", () => {
  for (const direction of ["LR", "RL", "TB"]) {
    const m = layout(parse(ZONES + '\ndirection ' + direction + '\napplicant -> portal "443"'));
    const e = m.edges.find((x) => x.from === "applicant" && x.to === "portal"), dmz = m.groups.find((g) => g.id === "dmz");
    if (direction === "TB") assert.ok(e.mx <= dmz.x - 8, "beside the frame");
    else assert.ok(e.my <= dmz.y - 12, "above the frame");
  }
});
