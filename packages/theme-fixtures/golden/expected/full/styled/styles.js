// The theme's styles for your own styled components: `styled.a`${buttonStyles.root({ kind: "soft" })}``. Each call gives CSS as a string. No directive, and no import of styled-components.
import { LAYERS } from "./_layers.js";

const unknown = (fn, what, name, known) => {
  let dev = false;
  try { dev = process.env.NODE_ENV !== "production"; } catch {}
  if (dev && !known.includes(String(name))) throw new Error(`${fn}: unknown ${what} "${name}": this theme has ${known.map((k) => `"${k}"`).join(", ") || "none here"}`);
};
const own = (of, name) => Object.prototype.hasOwnProperty.call(of, name);
const text = (rules, given, options) => {
  const unlayered = options?.unlayered === true;
  let css = "";
  let open = [];
  for (const [layer, at, axes, on, lines] of rules) {
    let fixed = 0;
    if (axes.some(([axis, value], i) => own(given, axis) && given[axis] != null && ((fixed |= 1 << i), String(given[axis]) !== value))) continue;
    const under = unlayered ? at : [`@layer ${layer}`, ...at];
    let same = 0;
    while (same < open.length && open[same] === under[same]) same++;
    css += "}".repeat(open.length - same) + under.slice(same).map((w) => `${w}{`).join("") + `${on[fixed]}{${lines}}`;
    open = under;
  }
  return css === "" ? "" : `${unlayered ? "" : LAYERS}${css}${"}".repeat(open.length)}`;
};
const part = (fn, axes, rules) => (props, options) => {
  const given = (props ?? {});
  for (const [axis, value] of Object.entries(given)) {
    unknown(fn, "axis", axis, Object.keys(axes));
    if (value != null) unknown(fn, `value of "${axis}"`, value, axes[axis] ?? []);
  }
  return text(rules, given, options);
};
const presets = (fn, all) => (name, options) => {
  unknown(fn, "preset", name, Object.keys(all));
  return own(all, name) ? text([["refract.base.parts", [], [], ["&"], all[name]]], {}, options) : "";
};

export const buttonStyles = {
  root: /*#__PURE__*/ part("buttonStyles.root()", {"kind":["solid","soft","outline"],"position":["none","first","middle","last"]}, [
    ["refract.base.parts",[],[],["&"],"font-family: var(--df-font);font-size: var(--df-text-control);font-weight: var(--df-font-weight-medium);line-height: var(--df-leading-snug);display: inline-flex;align-items: center;justify-content: center;gap: var(--df-spacing-control-gap);height: var(--df-sizes-control);box-sizing: border-box;position: relative;padding-inline: var(--df-spacing-control-x);border-radius: var(--df-radius-control);border-width: var(--df-border-width-thin);border-style: solid;border-color: transparent;background: var(--df-color-tone);color: var(--df-color-tone-on-fill);cursor: pointer;-webkit-user-select: none;user-select: none;white-space: nowrap;text-decoration: none;transition-property: background-color, color, box-shadow;transition-duration: var(--df-duration-fast);transition-timing-function: var(--df-ease);"],
    ["refract.base.parts",[],[["kind","soft"]],["&:where([data-df-button-kind=\"soft\"])","&"],"background: var(--df-color-tone-tint);color: var(--df-color-tone-text);"],
    ["refract.base.parts",[],[["kind","outline"]],["&:where([data-df-button-kind=\"outline\"])","&"],"background: transparent;border-color: var(--df-color-tone-line);color: var(--df-color-tone-text);"],
    ["refract.base.parts",[],[["position","first"]],["&:where([data-df-button-position=\"first\"])","&"],"border-start-end-radius: 0;border-end-end-radius: 0;"],
    ["refract.base.parts",[],[["position","middle"]],["&:where([data-df-button-position=\"middle\"])","&"],"border-radius: 0;margin-inline-start: calc(-1 * var(--df-border-width-thin));"],
    ["refract.base.parts",[],[["position","last"]],["&:where([data-df-button-position=\"last\"])","&"],"border-start-start-radius: 0;border-end-start-radius: 0;margin-inline-start: calc(-1 * var(--df-border-width-thin));"],
    ["refract.interactive.parts",["@media (hover: hover)"],[],["&:where(:hover:not(:disabled, [disabled], [aria-disabled=\"true\"]))"],"background: var(--df-color-tone-fill-hover);"],
    ["refract.interactive.parts",["@media (hover: hover)"],[["kind","soft"]],["&:where([data-df-button-kind=\"soft\"]:hover:not(:disabled, [disabled], [aria-disabled=\"true\"]))","&:where(:hover:not(:disabled, [disabled], [aria-disabled=\"true\"]))"],"background: var(--df-color-tone-tint-hover);"],
    ["refract.interactive.parts",["@media (hover: hover)"],[["kind","outline"]],["&:where([data-df-button-kind=\"outline\"]:hover:not(:disabled, [disabled], [aria-disabled=\"true\"]))","&:where(:hover:not(:disabled, [disabled], [aria-disabled=\"true\"]))"],"background: var(--df-color-tone-tint);"],
    ["refract.interactive.parts",[],[],["&:where(:focus-visible)"],"outline: none;box-shadow: var(--df-shadow-focus);z-index: 1;"],
    ["refract.interactive.parts",[],[],["&:where(:active:not(:disabled, [disabled], [aria-disabled=\"true\"]))"],"background: var(--df-color-tone-fill-pressed);"],
    ["refract.interactive.parts",[],[["kind","soft"]],["&:where([data-df-button-kind=\"soft\"]:active:not(:disabled, [disabled], [aria-disabled=\"true\"]))","&:where(:active:not(:disabled, [disabled], [aria-disabled=\"true\"]))"],"background: var(--df-color-tone-tint-pressed);"],
    ["refract.interactive.parts",[],[["kind","outline"]],["&:where([data-df-button-kind=\"outline\"]:active:not(:disabled, [disabled], [aria-disabled=\"true\"]))","&:where(:active:not(:disabled, [disabled], [aria-disabled=\"true\"]))"],"background: var(--df-color-tone-tint-hover);"],
    ["refract.selected.parts",[],[],["&:where([aria-pressed=\"true\"])"],"background: var(--df-color-tone-fill-pressed);"],
    ["refract.selected.parts",[],[["kind","soft"]],["&:where([data-df-button-kind=\"soft\"][aria-pressed=\"true\"])","&:where([aria-pressed=\"true\"])"],"background: var(--df-color-tone);color: var(--df-color-tone-on-fill);"],
    ["refract.selected.parts",[],[["kind","outline"]],["&:where([data-df-button-kind=\"outline\"][aria-pressed=\"true\"])","&:where([aria-pressed=\"true\"])"],"background: var(--df-color-tone-tint-pressed);"],
    ["refract.invalid-disabled.parts",[],[],["&:where(:disabled, [disabled], [aria-disabled=\"true\"])"],"opacity: var(--df-opacity-disabled);cursor: not-allowed;"],
    ["refract.env.parts",["@media (prefers-reduced-motion: reduce)"],[],["&"],"transition-duration: 0ms;"],
    ["refract.env.parts",["@media (forced-colors: active)"],[],["&:where(:focus-visible)"],"outline: 3px solid transparent;outline-offset: 0;"],
  ]),
  icon: /*#__PURE__*/ part("buttonStyles.icon()", {"kind":["solid","soft","outline"],"position":["none","first","middle","last"]}, [
    ["refract.base.parts",[],[],["&"],"display: inline-flex;flex-shrink: 0;width: 1em;height: 1em;transition-property: transform;transition-duration: var(--df-duration-fast);transition-timing-function: var(--df-ease);"],
    ["refract.interactive.parts",["@media (hover: hover)"],[],["&:where(:where(.df-button:hover:not(:disabled, [disabled], [aria-disabled=\"true\"])) *)"],"transform: translateX(2px);"],
    ["refract.env.parts",["@media (prefers-reduced-motion: reduce)"],[],["&"],"transition-duration: 0ms;"],
  ]),
};

export const mixins = {
  typography: /*#__PURE__*/ presets("mixins.typography()", {"control":"font-family: var(--df-font);font-size: var(--df-text-control);font-weight: var(--df-font-weight-medium);line-height: var(--df-leading-snug);"}),
};
