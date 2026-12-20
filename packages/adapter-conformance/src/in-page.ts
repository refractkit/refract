// The in-page half of the layers form (M1.T6.S16, Q998): the function a runner evaluates in the page, so a runner only drives a browser. It is self-contained (Playwright and others send it as source text): no import, no closure.
// For one probe it reads the computed value of each property (`got`) and what the same engine computes for the model's literal on a bare sibling (`want`): same parent (so inherited values are the same), the probe's own font size and
// colour (an em, a unitless line height, `currentcolor`), a border and outline style (a width reads 0 beside `none`) and a box a transform and a width apply to.
import type { LayersReading } from "./layers.ts";

/** Reads one probe. Evaluate it in the page with `[id, props]`; transitions are finished first, never waited for. */
export function readProbeInPage(args: readonly [string, Readonly<Record<string, string>>]): LayersReading[] {
  const [id, props] = args;
  const el = document.querySelector(`[data-lc="${id}"]`) as HTMLElement;
  getComputedStyle(el).getPropertyValue("color"); // the style recalc that starts a transition
  for (const a of document.getAnimations()) a.finish();
  const own = getComputedStyle(el) as unknown as Record<string, string>;
  const tag = el.tagName.toLowerCase();
  const ref = document.createElement(tag === "body" || tag === "html" ? "div" : tag);
  (tag === "body" ? el : el.parentElement!).appendChild(ref);
  const sib = getComputedStyle(ref) as unknown as Record<string, string>;
  const rows = Object.entries(props).map(([prop, literal]) => {
    ref.style.cssText = `border-style: solid; outline-style: solid; display: inline-flex; font-size: ${own["fontSize"]}; color: ${own["color"]}`;
    const style = ref.style as unknown as Record<string, string>;
    style[prop] = literal;
    const taken = prop in ref.style && style[prop] !== "";
    return { prop, got: own[prop]!, want: sib[prop]!, taken };
  });
  ref.remove();
  return rows;
}

/** Whether the state a probe asks for holds on its element (`:hover`, `:active`, `:focus-visible`), read in the page. */
export function holdsInPage(args: readonly [string, string]): boolean {
  const el = document.querySelector(`[data-lc="${args[0]}"]`) as HTMLElement;
  return el.matches(args[1]);
}
