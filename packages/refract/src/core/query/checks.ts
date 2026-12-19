// M1.T5.S10 (step 150b): the colour checks as data (ADR 0008 decisions 1 and 3; the `audit` command that reads them is M1.T8.S6's). For every part and
// every context it distinguishes, the text colour (`color`, own or inherited) against the background it paints on (`backgroundOf`): the WCAG 2 ratio
// and the APCA Lc. A non-root part is measured in each of its root's contexts that paint differently (Q901), and the row's context names the ancestors
// used. Colours are judged as the build prints them (mapped into sRGB, whole 0–255 channels): translucent background layers are composited down to the
// first opaque one, a translucent text over the result. A pairing core cannot know is left out, never guessed: a `currentColor` or unresolved text, no
// opaque background, a background image on a layer used.
import { apcaLc, rgbOf, wcagRatio } from "../colour/contrast.js";
import type { Rgb } from "../colour/contrast.js";
import type { Source, ThemeModel } from "../model/types.js";
import { backgroundOf, colourOf, parts } from "./library.js";
import { contexts, resolve, withRoot } from "./resolve.js";
import type { PartContext, PartFacts } from "./resolve.js";

/** One measured pairing. Colours as `#rrggbb` (as printed); `background.part` is the part whose layer is opaque (the checked part or an ancestor). */
export interface ColourCheck {
  readonly part: string;
  /** The context measured, with every ancestor used (the root included). */
  readonly context: PartContext;
  readonly text: { readonly color: string; readonly source: Source; readonly inherited?: true };
  readonly background: { readonly color: string; readonly source: Source; readonly part: string; readonly layers: number };
  /** WCAG 2 contrast ratio, 1–21, floored to two decimals (4.499 is 4.49: a pass at 4.5 is a pass). */
  readonly wcag2: number;
  /** APCA Lc of the text over the background, signed (positive dark on light), one decimal. */
  readonly apca: number;
}

const hex = (c: Rgb): string => `#${c.map((x) => x.toString(16).padStart(2, "0")).join("")}`;
const over = (top: Rgb, alpha: number, bottom: Rgb): Rgb => top.map((x, i) => Math.round(x * alpha + bottom[i]! * (1 - alpha))) as unknown as Rgb;

/** One pairing in one context, or undefined when core cannot measure it. */
export function checkIn(model: ThemeModel, part: string, context: PartContext): ColourCheck | undefined {
  const ctx = withRoot(part, context);
  const text = resolve(model, part, ctx).find((r) => r.property === "color");
  const tc = colourOf(text);
  if (text === undefined || tc === undefined) return undefined;
  const layers = backgroundOf(model, part, ctx);
  const last = layers[layers.length - 1];
  if (last === undefined || layers.some((l) => l.image) || (colourOf(last.winner)?.alpha ?? 0) < 1) return undefined;
  let b = rgbOf(colourOf(last.winner)!);
  for (let i = layers.length - 2; i >= 0; i--) {
    const c = colourOf(layers[i]!.winner);
    if (c === undefined) return undefined;
    b = over(rgbOf(c), c.alpha, b);
  }
  const t = tc.alpha >= 1 ? rgbOf(tc) : over(rgbOf(tc), tc.alpha, b);
  return {
    part, context: ctx,
    text: { color: hex(t), source: text.source, ...(text.inherited && { inherited: true as const }) },
    background: { color: hex(b), source: last.winner.source, part: last.part, layers: layers.length },
    wcag2: Math.floor(wcagRatio(t, b) * 100) / 100,
    apca: Math.round(apcaLc(t, b) * 10) / 10,
  };
}

/** The contexts of a part's root that paint differently (background, colour, background image), modes aside: what a child part is crossed with (Q901). */
function rootVariants(model: ThemeModel, root: string): PartFacts[] {
  const seen = new Map<string, PartFacts>();
  for (const c of contexts(model, root)) {
    const paint = resolve(model, root, { ...c, modes: undefined }).filter((r) => r.property === "backgroundColor" || r.property === "color" || r.property === "backgroundImage");
    const key = JSON.stringify(paint.map((r) => [r.property, r.value]));
    if (!seen.has(key)) seen.set(key, { part: root, axes: c.axes, states: c.states, aria: c.aria });
  }
  return [...seen.values()];
}

/** The checks of one part over its contexts (all of them, or the ones given); a non-root part's contexts are crossed with its root's paint variants. */
export function checksOf(model: ThemeModel, part: string, list: readonly PartContext[] = contexts(model, part)): ColourCheck[] {
  const root = `${part.split(".")[0]}.root`;
  const variants = part === root ? [] : rootVariants(model, root);
  const out: ColourCheck[] = [];
  const seen = new Set<string>();
  for (const c of list) {
    const ctx = withRoot(part, c);
    const fixed = (ctx.ancestors ?? []).find((a) => a.part === root);
    const read = fixed !== undefined && (Object.keys(fixed.axes ?? {}).length > 0 || (fixed.states ?? []).length > 0 || Object.keys(fixed.aria ?? {}).length > 0);
    const tries = variants.length === 0 || read ? [ctx] : variants.map((v) => ({ ...ctx, ancestors: (ctx.ancestors ?? []).map((a) => (a.part === root ? v : a)) }));
    for (const t of tries) {
      const row = checkIn(model, part, t);
      if (row === undefined) continue;
      const key = JSON.stringify([row.context, row.text.color, row.background.color]);
      if (!seen.has(key)) { seen.add(key); out.push(row); }
    }
  }
  return out;
}

/** Every text/background pairing of every part in every context it distinguishes (ADR 0008 decision 3), as data. */
export const checks = (model: ThemeModel): ColourCheck[] => parts(model).flatMap((p) => checksOf(model, p));
