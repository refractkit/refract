// The in-page half of the layers form (M1.T6.S16, Q998): the function a runner evaluates in the page, so a runner only drives a browser. It is self-contained (Playwright and others send it as source text): no import, no closure.
// For one probe it reads the computed value of each property (`got`) and what the same engine computes for the model's literal on a bare sibling (`want`): same parent (so inherited values are the same), the probe's own font size and
// colour (an em, a unitless line height, `currentcolor`), a border and outline style (a width reads 0 beside `none`) and a box a transform and a width apply to.
import type { LayersReading } from "./layers.ts";

/** Reads one probe. Evaluate it in the page with `[id, props]`; transitions are finished first, never waited for. */
export function readProbeInPage(args: readonly [string, Readonly<Record<string, string>>]): LayersReading[] {
  const [id, props] = args;
  const el = document.querySelector(`[data-lc="${id}"]`) as HTMLElement;
  getComputedStyle(el).getPropertyValue("color"); // the style recalc that starts a transition
  for (const a of document.getAnimations()) { try { a.finish(); } catch { a.cancel(); /* an infinite animation (a spinner, a shimmer) has no end: it is cancelled, so the computed value is the cascade's, not the frame the clock is at */ } }
  const own = getComputedStyle(el) as unknown as Record<string, string>;
  const tag = el.tagName.toLowerCase();
  const ref = document.createElement(tag === "body" || tag === "html" ? "div" : tag);
  (tag === "body" ? el : tag === "html" ? document.body : el.parentElement!).appendChild(ref); // the root element has no parent: its bare sibling sits in the body
  const sib = getComputedStyle(ref) as unknown as Record<string, string>;
  const parentDisplay = tag === "body" || tag === "html" ? "" : getComputedStyle(el.parentElement!).display;
  const inFlowOfGrid = /flex|grid/.test(parentDisplay);
  const rows = Object.entries(props).map(([prop, literal]) => {
    // a CSS-wide keyword (`unset`) is read against the probe's own box (its border and outline styles, display, sizing): the reference's own would make a border a width
    const wide = /^(unset|initial|inherit|revert|revert-layer)$/.test(literal.trim()) || (/^border(Top|Right|Bottom|Left)?Width$/.test(prop) && /^(thin|medium|thick)$/.test(literal.trim())); // a width keyword reads 0 beside a style of none, as `unset` does
    const mirror = wide ? `border-style: ${own["borderTopStyle"]}; outline-style: ${own["outlineStyle"]}; display: ${own["display"]}; box-sizing: ${own["boxSizing"]}` : "border-style: solid; outline-style: solid; display: inline-flex; box-sizing: content-box";
    ref.style.cssText = `${mirror}; transition: none; animation: none; position: ${own["position"]}; font-size: ${own["fontSize"]}; color: ${own["color"]}`;
    const style = ref.style as unknown as Record<string, string>;
    style[prop] = literal;
    const taken = prop in ref.style && style[prop] !== "";
    // the used size of a box follows the layout around it, which a bare sibling does not share: an item of a flex or grid container (flex-basis, grow, stretch), or a size the text leaves to the layout (`auto`, `unset`, `fit-content`)
    const lit = literal.trim();
    const sizeProp = /^(width|height|minWidth|maxWidth|minHeight|maxHeight)$/.test(prop);
    const layout =
      (sizeProp && (inFlowOfGrid || wide || /^(auto|fit-content|max-content|min-content|stretch)$/.test(lit))) ||
      (/^(top|right|bottom|left|inset.*)$/.test(prop) && /^(auto|unset)$/.test(lit)) || // the used offset of an `auto` inset
      (/^(transform|translate)$/.test(prop) && lit.includes("%")) || // a percentage of the element's own box
      (/^gridTemplate(Columns|Rows)$/.test(prop) && /grid/.test(own["display"]!)); // a grid container's tracks compute to the used sizes
    const skip = layout ? "a value that follows the layout (a size or offset the layout decides, a percentage of the own box, grid tracks): not comparable with a bare sibling" : undefined;
    return { prop, got: own[prop]!, want: sib[prop]!, taken, ...(skip !== undefined && { skip }) };
  });
  ref.remove();
  return rows;
}

/** Whether the state a probe asks for holds on its element (`:hover`, `:active`, `:focus-visible`), read in the page. */
export function holdsInPage(args: readonly [string, string]): boolean {
  const el = document.querySelector(`[data-lc="${args[0]}"]`) as HTMLElement;
  return el.matches(args[1]);
}
