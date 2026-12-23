// Render a laid out graph to SVG. A node carries its id and an edge its two ends as data attributes, so the viewer
// can trace a path without the source. Classes let the stylesheet set the theme; the colours are written on the shapes
// too, for copies that travel without it, such as a share card.

import { palette } from "./theme.mjs";

function esc(s) {
  return String(s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function truncate(label, w) {
  const max = Math.floor((w - 20) / 7.3);
  if (label.length <= max) return label;
  return label.slice(0, Math.max(1, max - 1)) + "\u2026";
}

export function nodeShape(n, P, stroke = P.nodeStroke) {
  const { x, y, w, h, shape } = n;
  const base = `class="nq-shape" fill="${P.nodeFill}" stroke="${stroke}" stroke-width="1.5"`;
  if (shape === "round" || shape === "actor") {
    const r = h / 2;
    return `<rect ${base} x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ry="${r}"/>`;
  }
  if (shape === "store") {
    const r = w / 2;
    return `<path ${base} d="M ${x} ${y + 6} a ${r} 6 0 0 1 ${w} 0 v ${h - 12} a ${r} 6 0 0 1 ${-w} 0 Z"/>` +
      `<path class="nq-shape-line" stroke="${stroke}" stroke-width="1.3" fill="none" d="M ${x} ${y + 6} a ${r} 6 0 0 0 ${w} 0"/>`;
  }
  if (shape === "queue") {
    const at = [8, 14].map((d) => `M ${x + w - d} ${y} v ${h}`).join(" ");
    return `<rect ${base} x="${x}" y="${y}" width="${w}" height="${h}" rx="2" ry="2"/>` +
      `<path class="nq-shape-line" stroke="${stroke}" stroke-width="1.3" fill="none" d="${at}"/>`;
  }
  if (shape === "diamond") {
    const cx = x + w / 2, cy = y + h / 2;
    return `<polygon ${base} points="${cx},${y} ${x + w},${cy} ${cx},${y + h} ${x},${cy}"/>`;
  }
  return `<rect ${base} x="${x}" y="${y}" width="${w}" height="${h}" rx="2" ry="2"/>`;
}

// the frames go under everything. Their names go over the arrows, on the side the reading begins from, and cut a gap in any
// line that would run through them
export function frames(model, P) {
  return model.groups.map((g) =>
    `<g class="nq-group" data-group="${esc(g.id)}">` +
    `<rect class="nq-group-box" fill="${P.groupFill}" stroke="${P.groupStroke}" stroke-dasharray="5 4" x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="2"/></g>`).join("");
}
export function frameNames(model, P) {
  const rl = model.direction === "RL";
  return model.groups.map((g) =>
    `<g class="nq-group" data-group="${esc(g.id)}">` +
    `<text class="nq-group-label" fill="${P.groupText}" stroke="${P.bg}" stroke-width="6" stroke-linejoin="round" paint-order="stroke" font-size="12" font-weight="600" x="${rl ? g.x + g.w - 12 : g.x + 12}" y="${g.y + 19}"${rl ? ' text-anchor="end"' : ""}>${esc(g.label)}</text></g>`).join("");
}

export function renderSVG(model, P) {
  P = P || palette("dark");
  const parts = [];
  parts.push(
    `<svg class="nq-svg" data-kind="graph" viewBox="0 0 ${model.width} ${model.height}" ` +
    `xmlns="http://www.w3.org/2000/svg" font-family="-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">`
  );
  parts.push(
    `<defs>` +
    `<marker id="nq-arrow" markerWidth="11" markerHeight="8" refX="10.5" refY="4" orient="auto" markerUnits="userSpaceOnUse">` +
    `<path d="M0,0 L11,4 L0,8 Z" class="nq-arrowhead" fill="${P.edge}"/></marker>` +
    `<marker id="nq-arrow-hot" markerWidth="11" markerHeight="8" refX="10.5" refY="4" orient="auto" markerUnits="userSpaceOnUse">` +
    `<path d="M0,0 L11,4 L0,8 Z" class="nq-arrowhead-hot" fill="${P.hot}"/></marker>` +
    `</defs>`
  );

  parts.push(`<g class="nq-viewport">`);

  parts.push(frames(model, P));

  for (const e of model.edges) {
    parts.push(
      `<g class="nq-edge" data-edge="${e.id}" data-from="${esc(e.from)}" data-to="${esc(e.to)}">` +
      `<path class="nq-edge-path" stroke="${P.edge}" stroke-width="1.6" d="${e.d}" fill="none" marker-end="url(#nq-arrow)"/>` +
      (e.label
        ? `<g class="nq-edge-label"><rect class="nq-edge-label-bg" fill="${P.edgeBg}" x="${e.mx - e.label.length * 3.4 - 5}" y="${e.my - 9}" width="${e.label.length * 6.8 + 10}" height="17" rx="1"/>` +
          `<text fill="${P.edgeText}" font-size="12" x="${e.mx}" y="${e.my + 4}" text-anchor="middle">${esc(e.label)}</text></g>`
        : "") +
      `</g>`
    );
  }

  parts.push(frameNames(model, P));

  for (const n of model.nodes) {
    parts.push(
      `<g class="nq-node" data-node="${esc(n.id)}" data-shape="${esc(n.shape)}">` +
      nodeShape(n, P) +
      `<text class="nq-node-label" fill="${P.nodeText}" font-size="13" font-weight="500" x="${n.shape === "queue" ? n.cx - 6 : n.cx}" y="${n.cy + (n.shape === "store" ? 7 : 4)}" text-anchor="middle">${esc(truncate(n.label, n.w))}</text>` +
      `</g>`
    );
  }

  parts.push(`</g></svg>`);
  return parts.join("");
}
