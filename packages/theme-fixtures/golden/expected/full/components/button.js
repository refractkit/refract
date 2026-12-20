import { callable, lookup, makePart } from "../_runtime.js";

const axes = {
  kind: { attribute: "data-df-button-kind", values: ["solid", "soft", "outline"], default: "solid", parts: ["root"] },
  position: { attribute: "data-df-button-position", values: ["none", "first", "middle", "last"], default: "none", parts: ["root"] },
};
const modes = {
  theme: { attribute: "data-df-theme", values: ["light", "dark"], default: "light" },
  tone: { attribute: "data-df-tone", values: ["accent", "neutral", "danger"], default: "accent" },
  size: { attribute: "data-df-size", values: ["sm", "md", "lg"], default: "md" },
};

const root = /*#__PURE__*/ makePart({
  component: "button", part: "root", anchor: "df-button", className: "df-button", axes, modes,
  attributes: ["data-df-button-kind", "data-df-button-position", "data-df-theme", "data-df-tone", "data-df-size"],
});
// only what the part varies by state or axis, axes by their theme name (the override warning's input, ADR 0007 decision 7)
root.varies = {
  "border-radius": ["position"],
  "border-color": ["kind"],
  background: ["hover", "active", "pressed", "kind"],
  color: ["pressed", "kind"],
  cursor: ["disabled"],
  outline: ["focus-visible"],
  "box-shadow": ["focus-visible"],
  "z-index": ["focus-visible"],
  opacity: ["disabled"],
  "margin-inline-start": ["position"],
};
const icon = /*#__PURE__*/ makePart({
  component: "button", part: "icon", anchor: "df-button-icon", className: "df-button-icon", axes: {}, modes,
  attributes: ["data-df-theme", "data-df-tone", "data-df-size"],
});
icon.varies = { transform: ["within(root/hover)"] };

const parts = { root, icon };
export default /*#__PURE__*/ callable(root, {
  root,
  icon,
  $axes: axes,
  $modes: { theme: modes.theme.values, tone: modes.tone.values, size: modes.size.values },
  $part: (name) => lookup(parts, name),
});
