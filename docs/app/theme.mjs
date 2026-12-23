// The colours of the two themes. On the page and in a rendered file the stylesheet does the colouring. A share card has
// to look right in tools that read no stylesheet, so the renderers also write these colours on the shapes themselves.
// Every node is drawn with one line: its shape says what it is, and petrol is kept for the path being traced.

const DARK = {
  bg: "#1d2126", line: "#3c444c", text: "#f0f2f4", dim: "#b1b9c1", accent: "#6cc0ce", hot: "#6cc0ce",
  nodeFill: "#272c32", nodeStroke: "#d6dce1", nodeText: "#ffffff",
  edge: "#a7b0b8", edgeText: "#dde2e6", edgeBg: "#1d2126",
  groupFill: "none", groupStroke: "#7d8790", groupText: "#c9d0d6",
  lifeline: "#717b85", msg: "#bcc5cc", noteFill: "#3a434b", noteText: "#ffffff",
  added: "#82cfa7", removed: "#f0914a", changed: "#e5cf72",
};

const LIGHT = {
  bg: "#ffffff", line: "#d7dde3", text: "#10161c", dim: "#47535f", accent: "#0b6170", hot: "#0b6170",
  nodeFill: "#ffffff", nodeStroke: "#1d2126", nodeText: "#10161c",
  edge: "#56616c", edgeText: "#33404b", edgeBg: "#ffffff",
  groupFill: "none", groupStroke: "#84909b", groupText: "#33404b",
  lifeline: "#9ba6b0", msg: "#47535f", noteFill: "#e4eaee", noteText: "#10161c",
  added: "#1b6847", removed: "#a8241b", changed: "#80580d",
};

export function palette(theme) {
  return theme === "light" ? LIGHT : DARK;
}
