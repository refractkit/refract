// The colours' build reports (ADR 0008 decision 3, the `checks` bullet; M1.T3.S11), each run on the finished model of the theme and again on each brand's: they read the model's values
// and what the values stage saw (`query.values`), and evaluate nothing of their own. The seed warning (`value.colour-mapped`) is the colour kind's `normalize`, and `value.far-seed` the
// ladder generator's: neither is here. A brand's run reports only what the brand changes (`values.theme` is the theme's).
//   mappedCount       `value.mapped-count` (note), one per model: the tokens where the chroma was lowered into sRGB (`sources`), and how many colours carry it.
//   liveDrift         `value.live-drift` (warning), one per live seed: a CSS printer prints the seed mapped, the browser computes the live expression over it and clips its end per channel
//                     (ADR 0008's engine note), so a function that asks for more chroma than sRGB holds differs from the build's value (chroma lowered). Past 2.0 on the 0 to 100 OKLab scale.
//                     problem  `a colour in this live seed's tree goes outside sRGB: the build lowers its chroma, the browser clips each channel, and they differ by <d> (0 to 100 scale; worst <path>)`
//                     fix      `keep the results inside sRGB (lower the chroma the functions ask for), or drop live from the seed`
//   contrastNearTie   `value.contrast-near-tie` (note), one per token (`nearTieMessages`).
//   contrastLow       `value.contrast-low` (note), one per token whose best pick is under AA (`lowMessages`, Q1056).
//   modePair          `shape.mode-pair` (warning, Q1345), the theme's run only: a colour group whose only children are the values of one mode (two or more; the theme
//                     (a pair written only inside a brand is not seen)
//                     mode's light/dark when none is declared) builds as two tokens, not one token with a mode value. Not when the theme reads a child by path (shades on purpose).
import { clipRgb255, oklabDistance, srgbToOklch } from "../../core/colour/index.js";
import { isColourValue } from "../../core/colour/normalize.js";
import type { ColourValue } from "../../core/colour/index.js";
import { message } from "../../core/messages/make.js";
import type { Message } from "../../core/messages/index.js";
import type { CheckQuery, CheckSpec } from "../../core/subsystem.js";
import { lowMessages, nearTieMessages } from "./functions.js";

/** More than this (OKLab, 0 to 100 scale) between the build's value and the browser's clip is a drift. */
export const DRIFT_LIMIT = 2.0;
const NAMED = 3;

const CLOSURES = new WeakMap<object, (path: string) => readonly string[]>();
/** The tokens each token reads, through every edge, over the model's own tokens: built on first use, once per model. */
function closureOf(query: CheckQuery): (path: string) => readonly string[] {
  const known = CLOSURES.get(query.model);
  if (known) return known;
  const reads = new Map(query.model.tokens.map((t) => [t.path, (t.reads ?? []).map((r) => r.path).filter((p) => p !== t.path)] as const));
  const memo = new Map<string, readonly string[]>();
  const f = (path: string): readonly string[] => {
    const had = memo.get(path);
    if (had) return had;
    const seen = new Set<string>();
    const stack = [...(reads.get(path) ?? [])];
    while (stack.length > 0) {
      const p = stack.pop()!;
      if (seen.has(p) || !reads.has(p)) continue;
      seen.add(p);
      stack.push(...reads.get(p)!);
    }
    memo.set(path, [...seen]);
    return [...seen];
  };
  CLOSURES.set(query.model, f);
  return f;
}

const list = (paths: readonly string[]): string => (paths.length <= NAMED ? paths.join(", ") : `${paths.slice(0, NAMED).join(", ")} and ${paths.length - NAMED} more`);
const prefixOf = (query: CheckQuery): string => (query.brand === undefined ? "" : `brands.${query.brand}.`);

function mappedCount(query: CheckQuery): Message[] {
  const v = query.values;
  if (!v || v.mapped.size === 0) return [];
  const tokens = new Map(query.model.tokens.map((t) => [t.path, t] as const));
  // where the map happened; a brand reports what it adds to the theme's
  const sources = query.model.tokens.map((t) => t.path).filter((p) => v.mapped.has(p) && !v.theme?.mapped.has(p));
  if (sources.length === 0) return [];
  const where = new Set(sources);
  const reads = closureOf(query);
  const colours = query.model.tokens.filter((t) => t.computed?.kind === "color");
  const hit = colours.filter((t) => where.has(t.path) || reads(t.path).some((p) => where.has(p)));
  const seed = sources.some((p) => tokens.get(p)?.value.kind === "literal");
  const pre = prefixOf(query);
  const problem = `${hit.length} of ${colours.length} colours had their chroma lowered to fit sRGB (${list(sources.map((p) => pre + p))}); expected for a ladder's lightest and darkest steps (\`refract check --list=mapped\` to show)`;
  return [{ ...message("value.mapped-count", "colors", problem, seed ? "write the seed inside sRGB: its own warning gives the value to paste" : undefined), sources: sources.map((p) => ({ path: p })) }];
}

const colourOf = (c: { value?: unknown }): ColourValue | undefined => (isColourValue(c.value) ? c.value : undefined);

function liveDrift(query: CheckQuery): Message[] {
  const v = query.values;
  if (!v || v.ends.length === 0) return [];
  const tokens = new Map(query.model.tokens.map((t) => [t.path, t] as const));
  const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
  // per live seed: the tokens of its tree that drift, and the worst
  const bySeed = new Map<string, { paths: string[]; worst: { path: string; d: number } }>();
  for (const e of v.ends) {
    if (!v.live(e.token) || v.theme?.ends.some((o) => o.token === e.token && same(o.mapped, e.mapped) && same(o.unmapped, e.unmapped))) continue;
    const [now, was] = [colourOf(e.mapped as { value?: unknown }), colourOf(e.unmapped as { value?: unknown })];
    if (!now || !was) continue;
    const [r, g, b] = clipRgb255(was).map((x) => x / 255) as [number, number, number];
    const d = oklabDistance({ ...srgbToOklch(r, g, b), alpha: was.alpha }, now);
    if (d <= DRIFT_LIMIT) continue;
    const seed = [e.token, ...closureOf(query)(e.token)].find((p) => tokens.get(p)?.live === true) ?? e.token;
    const had = bySeed.get(seed) ?? { paths: [], worst: { path: e.token, d } };
    if (!had.paths.includes(e.token)) had.paths.push(e.token);
    if (d > had.worst.d) had.worst = { path: e.token, d };
    bySeed.set(seed, had);
  }
  const pre = prefixOf(query);
  return [...bySeed].map(([seed, { paths, worst }]) => ({
    ...message("value.live-drift", seed, `${paths.length === 1 ? "a colour" : `${paths.length} colours`} in this live seed's tree go${paths.length === 1 ? "es" : ""} outside sRGB: the build lowers the chroma, the browser clips each channel, and they differ by up to ${worst.d.toFixed(1)} (0 to 100 scale; worst ${pre}${worst.path})`, "keep the results inside sRGB (lower the chroma the functions ask for), or drop live from the seed"),
    sources: paths.map((p) => ({ path: p })),
  }));
}

const contrastNearTie = (query: CheckQuery): Message[] => nearTieMessages(query.values?.data ?? []);
const contrastLow = (query: CheckQuery): Message[] => lowMessages(query.values?.data ?? []);

function modePair(query: CheckQuery): Message[] {
  if (query.brand !== undefined) return [];
  const modes = Object.entries(query.model.context.modes);
  const sets = modes.flatMap(([mode, m]) => (m.kind === "values" && m.values.length > 1 ? [{ mode, v: m.values, pair: !!m.scheme && m.values.length === 2 }] : []));
  if (!modes.some(([, m]) => m.kind === "values" && m.scheme)) sets.push({ mode: "theme", v: ["light", "dark"], pair: true });
  const kids = new Map<string, string[]>();
  for (const { path } of query.model.tokens) {
    const g = path.slice(0, path.lastIndexOf("."));
    if (g.startsWith("colors.")) kids.set(g, [...(kids.get(g) ?? []), path.slice(g.length + 1)]);
  }
  const text = JSON.stringify(query.theme);
  const out: Message[] = [];
  for (const [g, names] of kids) {
    const hit = sets.find((s) => names.length === s.v.length && s.v.every((v) => names.includes(v)));
    if (!hit) continue;
    if ([...kids.keys()].some((k) => k.startsWith(g + ".")) || query.model.tokens.some((t) => t.path === g) || names.some((n) => new RegExp(`${g}.${n}(?![\\w-])`.replace(/\./g, "\\.")).test(text))) continue;
    const [a, b] = hit.v;
    out.push(message("shape.mode-pair", g, `${g} has only the children ${hit.v.join(", ")}: they build as separate tokens, not one with a ${b} value`, hit.pair ? `write ${g.slice(g.lastIndexOf(".") + 1)}: [<${a}>, <${b}>], or rename the children if they are shades` : `write ${g.slice(g.lastIndexOf(".") + 1)}: { value: <${a}>, modes: { ${hit.mode}: { ${b}: <${b}> } } }, or rename the children if they are shades`));
  }
  return out;
}

export const COLOUR_CHECKS = {
  modePair: { sort: "build", run: modePair },
  mappedCount: { sort: "build", run: mappedCount },
  liveDrift: { sort: "build", run: liveDrift },
  contrastNearTie: { sort: "build", run: contrastNearTie },
  contrastLow: { sort: "build", run: contrastLow },
} as const satisfies Record<string, CheckSpec>;
