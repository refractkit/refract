// The in-page half of the layers form (layers form): the function a runner evaluates in the page, so a runner only drives a browser. It is self-contained (Playwright and others send it as source text): no import, no closure.
// For one probe it reads the computed value of each property (`got`) and what the same engine computes for the model's literal on a bare sibling (`want`): same parent (so inherited values are the same), the probe's own font size and
// colour (an em, a unitless line height, `currentcolor`), a border and outline style (a width reads 0 beside `none`) and a box a transform and a width apply to.
import type { LayersReading } from "./layers.js";

/** Reads one probe. Evaluate it in the page with `[id, props, via]`; transitions are finished first, never waited for. `via` names a longhand that is read from a shorthand's literal (`{ fontSize: ["font", "12px/1 serif"] }`): the sibling gets the shorthand, the longhand is compared. */
export function readProbeInPage(args: readonly [string, Readonly<Record<string, string>>, Readonly<Record<string, readonly [string, string]>>?]): LayersReading[] {
  const [id, props, via = {}] = args;
  const el = document.querySelector(`[data-lc="${id}"]`) as HTMLElement;
  getComputedStyle(el).getPropertyValue("color"); // the style recalc that starts a transition
  let cancelled = 0;
  for (const a of document.getAnimations()) { try { a.finish(); } catch { a.cancel(); cancelled++; /* an infinite animation (a spinner, a shimmer) has no end: it is cancelled, so the computed value is the cascade's, not the frame the clock is at */ } }
  const own = getComputedStyle(el) as unknown as Record<string, string>;
  const tag = el.tagName.toLowerCase();
  const ref = document.createElement(tag === "body" || tag === "html" ? "div" : tag);
  (tag === "body" ? el : tag === "html" ? document.body : el.parentElement!).appendChild(ref); // the root element has no parent: its bare sibling sits in the body
  const sib = getComputedStyle(ref) as unknown as Record<string, string>;
  const SIDES = ["Top", "Right", "Bottom", "Left"];
  // the properties read with the box removed come last: an element that loses its box loses its focus and its pointer state, which the other properties are read under
  const LAYOUT = /^(width|height|minWidth|maxWidth|minHeight|maxHeight|top|right|bottom|left|inset.*|gridTemplate(Columns|Rows))$/;
  const rows = Object.entries(props).sort(([a], [b]) => Number(LAYOUT.test(a)) - Number(LAYOUT.test(b))).map(([prop, literal]) => {
    const lit = literal.trim();
    // a CSS-wide keyword (`unset`) is read against the probe's own display and sizing
    const wide = /^(unset|initial|inherit|revert|revert-layer)$/.test(lit);
    // the sibling has the probe's border styles (each side) and outline style: a width reads 0 beside a style of none, on both sides; the styles are compared as properties of their own
    const mirror = [...SIDES.map((s) => `border-${s.toLowerCase()}-style: ${own[`border${s}Style`]}`), `outline-style: ${own["outlineStyle"]}`, wide ? `display: ${own["display"]}; box-sizing: ${own["boxSizing"]}` : "display: inline-flex; box-sizing: content-box"].join("; ");
    ref.style.cssText = `${mirror}; transition: none; animation: none; position: ${own["position"]}; font-size: ${own["fontSize"]}; color: ${own["color"]}`;
    const style = ref.style as unknown as Record<string, string>;
    const from = via[prop];
    style[from ? from[0] : prop] = from ? from[1] : literal;
    const taken = from ? from[0] in ref.style && style[from[0]] !== "" : prop in ref.style && style[prop] !== "";
    // the used value of a size, an offset or grid tracks follows the layout around the box, which a bare sibling does not share: with no box (`display: none`) the engine returns the computed value on both sides, so those are read so
    const layout = LAYOUT.test(prop);
    // a percentage of the element's own box (`translateX(-50%)`) is the one value that needs the box
    if (/^(transform|translate)$/.test(prop) && lit.includes("%")) return { prop, got: own[prop]!, want: sib[prop]!, taken, skip: "a % transform: a percentage of the element's own box, which the sibling does not share" };
    if (layout) {
      const prev = el.style.getPropertyValue("display"), prio = el.style.getPropertyPriority("display");
      el.style.setProperty("display", "none", "important");
      ref.style.setProperty("display", "none", "important");
      const got = own[prop]!, want = sib[prop]!;
      if (prev) el.style.setProperty("display", prev, prio); else el.style.removeProperty("display");
      return { prop, got, want, taken };
    }
    return { prop, got: own[prop]!, want: sib[prop]!, taken };
  });
  ref.remove();
  if (cancelled > 0 && rows.length > 0) (rows[0] as LayersReading).cancelled = cancelled;
  return rows;
}

/** Whether the state a probe asks for holds on its element (`:hover`, `:active`, `:focus-visible`), read in the page. */
export function holdsInPage(args: readonly [string, string]): boolean {
  const el = document.querySelector(`[data-lc="${args[0]}"]`) as HTMLElement;
  return el.matches(args[1]);
}

/** The content inline size of an element in px, read in the page: what a container query measures. A probe that asks for a container of 320px is read only where this says 320 (a part's own width, a padding or an inline display make another). */
export function contentWidthInPage(id: string): number {
  const el = document.querySelector(`[data-lc="${id}"]`) as HTMLElement;
  const cs = getComputedStyle(el);
  const sum = (...k: string[]): number => k.reduce((n, p) => n + (parseFloat(cs.getPropertyValue(p)) || 0), 0);
  return el.getBoundingClientRect().width - sum("padding-left", "padding-right", "border-left-width", "border-right-width");
}
