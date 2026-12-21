import { component } from "../_runtime.js";

// what each part varies by state or axis, axes by their theme name: the override warning's input (ADR 0007 decision 7), so filled in development only (Q1035)
const varies = /*#__PURE__*/ (() => {
  try {
    if (process.env.NODE_ENV !== "production") return {
      root: { "border-radius": ["position"], "border-color": ["kind"], background: ["hover", "active", "pressed", "kind"], color: ["pressed", "kind"], cursor: ["disabled"], outline: ["focus-visible"], "box-shadow": ["focus-visible"], "z-index": ["focus-visible"], opacity: ["disabled"], "margin-inline-start": ["position"] },
      icon: { transform: ["within(root/hover)"] },
    };
  } catch {}
  return {};
})();

export default /*#__PURE__*/ component("button", {
  axes: {
    kind: { attribute: "data-df-button-kind", values: ["solid", "soft", "outline"], default: "solid", parts: ["root"] },
    position: { attribute: "data-df-button-position", values: ["none", "first", "middle", "last"], default: "none", parts: ["root"] },
  },
  modes: { theme: ["light", "dark"], tone: ["accent", "neutral", "danger"], size: ["sm", "md", "lg"] },
  parts: {
    root: { className: "df-button", attributes: ["data-df-button-kind", "data-df-button-position", "data-df-theme", "data-df-tone", "data-df-size"] },
    icon: { className: "df-button-icon", attributes: ["data-df-theme", "data-df-tone", "data-df-size"] },
  },
  varies,
});

