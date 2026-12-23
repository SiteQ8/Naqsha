// One HTML file with the diagram, the stylesheet and the viewer inside it, so it opens anywhere without a server or a
// network. It reads the stylesheet and the viewer from docs/app, the same files the page uses.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { palette } from "../docs/app/theme.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = join(HERE, "..", "docs", "app");

function slug(s) {
  return (s || "naqsha").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "naqsha";
}
function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function toCard(model, svg, options) {
  options = options || {};
  const P = palette(options.theme === "light" ? "light" : "dark");
  const W = 1200, H = 630, PAD = 56;
  const FONT = "-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif";
  const title = model.title || options.title || "Diagram";
  const kindLabel = (model.kind === "sequence" ? "sequence diagram" : model.kind === "state" ? "state diagram" : "architecture diagram").replace(/^./, (c) => c.toUpperCase());
  const dw = model.width, dh = model.height;
  const areaX = PAD, areaY = 120, areaW = W - 2 * PAD, areaH = H - areaY - 64;
  const inner = svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONT}">
<rect width="${W}" height="${H}" fill="${P.bg}"/>
<text x="${PAD}" y="54" fill="${P.dim}" font-size="17">${esc(kindLabel)}</text>
<text x="${PAD}" y="96" fill="${P.text}" font-size="34" font-weight="700">${esc(title)}</text>
<line x1="${PAD}" y1="112" x2="${W - PAD}" y2="112" stroke="${P.line}" stroke-width="1"/>
<svg x="${areaX}" y="${areaY}" width="${areaW}" height="${areaH}" viewBox="0 0 ${dw} ${dh}" preserveAspectRatio="xMidYMid meet">${inner}</svg>
<text x="${W - PAD}" y="${H - 32}" fill="${P.accent}" font-size="19" font-weight="600" text-anchor="end">Naqsha</text>
</svg>`;
}

export function toHTML(model, svg, options) {
  options = options || {};
  const css = readFileSync(join(APP, "styles.css"), "utf8");
  const viewer = readFileSync(join(APP, "viewer.js"), "utf8");
  const title = model.title || options.title || "Naqsha diagram";
  const name = slug(title);
  const light = options.theme === "light";
  const adj = JSON.stringify(model.adj || { out: {}, in: {} });
  const isDiff = model.kind === "diff";
  const [one, hint] = {
    sequence: ["participant", "Click a participant to light its messages."],
    state: ["state", "Click a state to light where it leads and what leads to it."],
  }[model.kind] || ["node", "Click a node to light what it reaches and what reaches it."];
  const diffControls = isDiff ? `
  <span class="nq-set" role="group" aria-label="What to show">
    <button class="nq-btn nq-mode-btn" id="nq-m-before">Before</button>
    <button class="nq-btn nq-mode-btn" id="nq-m-after">After</button>
    <button class="nq-btn nq-mode-btn nq-on" id="nq-m-delta" title="Both versions, with what changed in colour">Both</button>
  </span>
  <span class="nq-legend"><span><i class="nq-lg-add"></i>added</span><span><i class="nq-lg-rem"></i>removed</span><span><i class="nq-lg-chg"></i>renamed</span></span>` : "";

  const toolbar = `<div class="nq-toolbar">
  <span class="nq-title">${esc(title)}</span>${diffControls}
  <input id="nq-search" class="nq-search" type="search" placeholder="Search" title="Search (/)" aria-label="Search the diagram" spellcheck="false">
  <span class="nq-set" role="group" aria-label="Zoom">
    <button class="nq-btn" id="nq-zout" title="Zoom out (-)" aria-label="Zoom out">&#8722;</button>
    <button class="nq-btn" id="nq-zin" title="Zoom in (+)" aria-label="Zoom in">&#43;</button>
    <button class="nq-btn" id="nq-zreset" title="Reset view (0)">Reset</button>
  </span>
  <button class="nq-btn" id="nq-theme" title="Dark or light (T)">Theme</button>
  <button class="nq-btn" id="nq-flow" title="Move the arrows (F)">Flow</button>
  <span class="nq-spacer"></span>
  <span class="nq-set" role="group" aria-label="Save"><span class="nq-set-name">Save</span>
    <button class="nq-btn" id="nq-svg">SVG</button>
    <button class="nq-btn" id="nq-png">PNG</button>
    <button class="nq-btn" id="nq-card" title="A 1200 by 630 picture to share">Card</button>
  </span>
  <span class="nq-hint" id="nq-hint" role="status">${esc(hint)}</span>
</div>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="generator" content="Naqsha">
<style>
html,body{margin:0;height:100%}
body{font:15px/1.5 system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif}
${css}
</style>
</head>
<body>
<div id="nq-root" class="nq-app${light ? " nq-light" : ""}">
${toolbar}
<div class="nq-stage" style="--nq-w:${Math.round(model.width)}px;--nq-h:${Math.round(model.height)}px">${svg}</div>
</div>
<script>${viewer}</script>
<script>
(function(){
  var adj = ${adj};
  var root = document.getElementById("nq-root");
  var api = window.NaqshaViewer.init(root, adj, { keys: true, name: ${JSON.stringify(name)}, title: ${JSON.stringify(title)} });
  if(!api) return;
  var s = document.getElementById("nq-search"), note = document.getElementById("nq-hint"), hint = note.textContent;
  s.addEventListener("input", function(){ note.textContent = api.search(s.value) || !s.value.trim() ? hint : "No ${one} by that name."; });
  document.getElementById("nq-theme").onclick = function(){ api.toggleTheme(); };
  document.getElementById("nq-zin").onclick = function(){ api.zoomBy(1.15); };
  document.getElementById("nq-zout").onclick = function(){ api.zoomBy(1/1.15); };
  document.getElementById("nq-zreset").onclick = function(){ api.resetView(); };
  document.getElementById("nq-svg").onclick = function(){ api.exportSVG(); };
  document.getElementById("nq-png").onclick = function(){ api.exportPNG(); };
  document.getElementById("nq-flow").onclick = function(){ var on = api.toggleFlow(); this.classList.toggle("nq-on", on); };
  document.getElementById("nq-card").onclick = function(){ api.exportCard(); };
  ${isDiff ? `
  function nqMode(m){ api.setMode(m); ["before","after","delta"].forEach(function(x){ var b=document.getElementById("nq-m-"+x); if(b) b.classList.toggle("nq-on", x===m); }); }
  document.getElementById("nq-m-before").onclick = function(){ nqMode("before"); };
  document.getElementById("nq-m-after").onclick = function(){ nqMode("after"); };
  document.getElementById("nq-m-delta").onclick = function(){ nqMode("delta"); };
  ` : ""}
})();
</script>
</body>
</html>`;
}
