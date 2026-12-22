// The colours of the two themes. On the page and in a rendered file the stylesheet does the colouring. A share card has
// to look right in tools that read no stylesheet, so the renderers also write these colours on the shapes themselves.
// Every node is drawn with one pen: its shape says what it is, and the warm colour is kept for the path being traced.

const DARK = {
  bg: "#1d3557", line: "#3f5c89", text: "#f3f6fb", dim: "#bccbe2", accent: "#ffb4a2", hot: "#ffb4a2",
  nodeFill: "#27456f", nodeStroke: "#c3d3ec", nodeText: "#ffffff",
  edge: "#94acd2", edgeText: "#d3deef", edgeBg: "#1d3557",
  groupFill: "none", groupStroke: "#7892bd", groupText: "#d3deef",
  lifeline: "#6f8ab6", msg: "#a9bedf", noteFill: "#355685", noteText: "#ffffff",
  added: "#86dca9", removed: "#ff8a94", changed: "#ffd166",
};

const LIGHT = {
  bg: "#f7f6f1", line: "#d3d6d6", text: "#14233a", dim: "#4d5f79", accent: "#b83a26", hot: "#b83a26",
  nodeFill: "#ffffff", nodeStroke: "#1d3557", nodeText: "#14233a",
  edge: "#5b7193", edgeText: "#3d4f6b", edgeBg: "#f7f6f1",
  groupFill: "none", groupStroke: "#8b9db8", groupText: "#3d4f6b",
  lifeline: "#a9b6ca", msg: "#4c6286", noteFill: "#e4e9f1", noteText: "#14233a",
  added: "#1a7f4b", removed: "#b3203f", changed: "#8a5a00",
};

export function palette(theme) {
  return theme === "light" ? LIGHT : DARK;
}
