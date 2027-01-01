import { makePortalHost, makePortalProps, makeScope } from "./_runtime.js";

export const theme = {
  name: "diffract",
  prefix: "df",
  strategy: "composed",
  root: ":root",
  layers: [
    "refract.tokens", "refract.reset", "refract.globals.rules", "refract.globals.scopes", "refract.globals.scopes.d1",
    "refract.base.parts.structures", "refract.base.parts", "refract.base.instances", "refract.base.scopes",
    "refract.base.scopes.d1", "refract.base.utilities", "refract.interactive.parts", "refract.interactive.instances",
    "refract.interactive.scopes", "refract.interactive.scopes.d1", "refract.interactive.utilities",
    "refract.selected.parts", "refract.selected.instances", "refract.selected.scopes", "refract.selected.scopes.d1",
    "refract.selected.utilities", "refract.invalid-disabled.parts", "refract.invalid-disabled.instances",
    "refract.invalid-disabled.scopes", "refract.invalid-disabled.scopes.d1", "refract.invalid-disabled.utilities",
    "refract.scopes", "refract.scopes.runtime", "refract.scopes.d1", "refract.env.floor", "refract.env.globals",
    "refract.env.parts", "refract.env.instances", "refract.env.utilities",
  ],
};
const registry = {
  theme: { attribute: "data-df-theme", values: ["light", "dark"] },
  tone: { attribute: "data-df-tone", values: ["accent", "neutral", "danger"] },
  size: { attribute: "data-df-size", values: ["sm", "md", "lg"] },
};
const scopes = { blue: { attributes: { "data-df-brand": "blue" } } };

/** The one markup helper, for any element: `<main {...scope({ theme: "dark" })}>`, `<section {...scope("blue")}>` (the brand
 *  shorthand), `scope({ brand: "blue", tone: "danger" })`. A brand's markup form is the same for an island and a brand-mode child. */
export const scope = /*#__PURE__*/ makeScope(scopes, registry);
/** A portal's host attributes, and the nearest scope and mode values of its trigger: separate, so a bundle without portals leaves them out. */
export const portalHost = /*#__PURE__*/ makePortalHost(scope);
export const portalProps = /*#__PURE__*/ makePortalProps(scopes, registry);
/** Global elements with attributes of their own: none in this theme. */
export const elements = {};
/** The same helpers from the data of `manifest.json`, for script tags and several themes in one bundle. */
export { apply, createHelpers, selector, toAttrs, toHtml } from "./_runtime.js";
