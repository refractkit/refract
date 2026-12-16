import { portalAttributes, scopeAttributes } from "./_runtime.js";

export const theme = {
  name: "diffract",
  prefix: "df",
  strategy: "composed",
  root: ":root",
  layers: [
    "refract.tokens", "refract.reset", "refract.globals.rules", "refract.base.parts",
    "refract.interactive.parts", "refract.selected.parts", "refract.invalid-disabled.parts",
    "refract.scopes.d1", "refract.env.parts",
  ],
};
const registry = {
  theme: { attribute: "data-df-theme", values: ["light", "dark"], default: "light" },
  tone: { attribute: "data-df-tone", values: ["accent", "neutral", "danger"], default: "accent" },
  size: { attribute: "data-df-size", values: ["sm", "md", "lg"], default: "md" },
};
const scopes = { blue: { route: "island", attributes: { "data-df-brand": "blue" } } };

/** The one markup helper, for any element: `<main {...scope({ theme: "dark" })}>`, `<section {...scope("blue")}>` (the brand
 *  shorthand), `scope({ brand: "blue", tone: "danger" })`. A brand's markup form is the same for an island and a brand-mode child. */
export const scope = (input) => scopeAttributes(scopes, registry, input);
/** Global elements with attributes of their own: none in this theme. */
export const elements = {};
/** Attributes for a portal host: the scope's markup form and the modes given. */
export const portalHost = ({ scope: name, modes: given } = {}) => ({ ...(name ? scope(name) : {}), ...scope(given) });
/** Attributes that give portalled content the trigger's scope and mode values. */
export const portalProps = (trigger) =>
  portalAttributes([...Object.values(registry).map((mode) => mode.attribute), ...Object.values(scopes).flatMap((s) => Object.keys(s.attributes))], trigger);
