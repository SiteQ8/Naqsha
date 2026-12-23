// The page: a source on the left and its diagram on the right, drawn by the engine the command line uses. Each change
// draws the diagram again, so the viewer of the last one is taken down first.
import { build, VERSION } from "./engine.mjs";

const EXAMPLES = {
  state: `type state
title Order lifecycle
direction LR

initial draft
state draft "Draft"
state submitted "Submitted"
state approved "Approved"
state shipped "Shipped"
final delivered "Delivered"
final cancelled "Cancelled"

draft -> submitted "submit"
submitted -> approved "approve"
submitted -> draft "request changes"
submitted -> cancelled "cancel"
approved -> shipped "ship"
shipped -> delivered "deliver"
approved -> cancelled "cancel"`,
  sequence: `type sequence
title Checkout
participant user "User"
participant web "Web app"
participant pay "Payments"
participant bank "Bank"
user -> web "click pay"
web -> pay "create charge"
pay -> bank "authorize"
bank --> pay "approved"
pay --> web "charge ok"
web -> web "write order"
note over web "idempotent"
web --> user "receipt"`,
  payments: `title Payments platform
direction LR

group edge "Edge"
group core "Core services"

node users "Users" shape=actor
node cdn "CDN" group=edge
node api "API gateway" group=edge
node auth "Auth service" group=core
node orders "Orders service" group=core
node db "PostgreSQL" shape=store group=core
node cache "Redis" shape=store group=core
node bus "Event bus" shape=queue group=core

edge users -> cdn "https"
edge cdn -> api "cache miss"
edge api -> auth "verify token"
edge api -> orders "place order"
edge orders -> db "read and write"
edge orders -> cache "read through"
edge orders -> bus "emit events"
edge bus -> orders "retry"`,
  cicd: `title CI and CD pipeline
direction LR

node dev "Developer" shape=actor
node pr "Pull request"
node build "Build"
node test "Test suite"
node scan "Security scan"
node stage "Staging"
node approve "Approval" shape=diamond
node prod "Production"

edge dev -> pr "push"
edge pr -> build
edge build -> test
edge build -> scan
edge test -> stage
edge scan -> stage
edge stage -> approve
edge approve -> prod "release"
edge prod -> stage "roll back"`,
  rag: `title Retrieval pipeline
direction LR

node user "User" shape=actor
node app "Chat app"
node embed "Embed query"
node vec "Vector store" shape=store
node rerank "Reranker"
node llm "LLM"
node docs "Documents" shape=store

edge user -> app "question"
edge app -> embed
edge embed -> vec "similarity search"
edge vec -> rerank "candidates"
edge rerank -> llm "top context"
edge docs -> vec "indexed"
edge llm -> app "answer"
edge app -> user "reply"`,
};

const root = document.getElementById("nq-root");
const stage = document.getElementById("nq-stage");
const ta = document.getElementById("nq-source");
const err = document.getElementById("nq-error");
let api = null;
let flowOn = false;

const id = (x) => document.getElementById(x);
const many = (n, one) => n + " " + one + (n === 1 ? "" : "s");

// what the title block under the drawing says about each type, and a first line for a source that has none yet
const KINDS = {
  graph: (m) => ["Graph", many(m.nodes.length, "node") + ", " + many(m.edges.length, "arrow"), "Click a node to light what it reaches and what reaches it.", 'node api "API"'],
  sequence: (m) => ["Sequence", many(m.participants.length, "participant") + ", " + many(m.steps.filter((s) => s.type === "message").length, "message"), "Click a participant to light its messages.", 'web -> pay "charge"'],
  state: (m) => ["State machine", many(m.nodes.length, "state") + ", " + many(m.edges.length, "move"), "Click a state to light where it leads and what leads to it.", 'open -> closed "resolve"'],
};
const ONE = { graph: "node", sequence: "participant", state: "state" };
let tip = "", one = "";

function render() {
  for (const key of Object.keys(EXAMPLES)) id("ex-" + key).setAttribute("aria-pressed", String(ta.value === EXAMPLES[key]));
  let result;
  try {
    result = build(ta.value);
  } catch (e) {
    err.textContent = e.message.charAt(0).toUpperCase() + e.message.slice(1) + ". The drawing shows the last source that could be read.";
    err.hidden = false;
    return;
  }
  err.hidden = true;
  const { ir, model } = result;
  if (api) api.destroy();
  stage.innerHTML = result.svg;
  stage.style.setProperty("--nq-w", model.width + "px");
  stage.style.setProperty("--nq-h", model.height + "px");
  api = window.NaqshaViewer.init(root, model.adj, { name: "naqsha", keys: false, title: ir.title || "Diagram" });
  if (api && flowOn) api.setFlow(true);
  const [type, size, hint, first] = KINDS[ir.type](model);
  const empty = !(model.nodes || model.participants).length;
  tip = empty ? "Nothing to draw yet. Write a first line in the source, such as " + first + "." : hint;
  one = empty ? "" : ONE[ir.type];
  id("b-title").textContent = ir.title || "No title yet";
  id("b-type").textContent = type;
  id("b-size").textContent = size;
  search();
}

// a name nothing carries leaves the whole drawing dim, so the line under it says why
function search() {
  const term = id("nq-search").value, found = api ? api.search(term) : 0;
  id("b-hint").textContent = found || !one || !term.trim() ? tip : "No " + one + " by that name.";
}

let timer = null;
ta.addEventListener("input", function () {
  clearTimeout(timer);
  timer = setTimeout(render, 250);
});

id("nq-search").addEventListener("input", search);
id("nq-theme").onclick = function () { if (api) api.toggleTheme(); };
id("nq-zin").onclick = function () { if (api) api.zoomBy(1.15); };
id("nq-zout").onclick = function () { if (api) api.zoomBy(1 / 1.15); };
id("nq-zreset").onclick = function () { if (api) api.resetView(); };
id("nq-svg").onclick = function () { if (api) api.exportSVG(); };
id("nq-png").onclick = function () { if (api) api.exportPNG(); };
id("nq-card").onclick = function () { if (api) api.exportCard(); };
id("nq-flow").onclick = function () { flowOn = !flowOn; if (api) api.setFlow(flowOn); this.classList.toggle("nq-on", flowOn); };

for (const key of Object.keys(EXAMPLES)) {
  id("ex-" + key).onclick = function () { ta.value = EXAMPLES[key]; ta.scrollTop = 0; stage.scrollLeft = 0; render(); };
}

id("nq-ver").textContent = VERSION;
ta.value = EXAMPLES.payments;
render();
