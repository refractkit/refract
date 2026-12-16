// The TS helpers of ADR 0004 decision 8 and ADR 0002 decision 6, as plain functions that return the data form, so
// `check/to-json.ts` writes the canonical JSON. TS/JS sugar only: the JSON is the canonical form (decision 8). Not
// part of the P7 stand-in (types/stand-in.ts stays unchanged).
// M0.T9.S4 item 10 (Q214): condition builders. Step 42c: `when` for `on` and `disabled` for `off` (Q276), camelCase state names (Q281). State keys sit in a `states` group (Q448); the builders below are for `when` entries.
// Step 41 refresh (2026-12-15): derivation builders `alpha` and
// `contrast` (Q239; the other six shipped functions aren't used here), the `pressed` state builder (Q233: the core
// state, not `aria("pressed")`), nested `when` in content (Q237), and the `tokens` tag for a composite (decision 6).
import { defineTheme as standInDefineTheme, ref } from "./stand-in.ts";
import type { RawThemeStandIn, Ref } from "./stand-in.ts";

export { ref };

export type Condition = Record<string, unknown>;
export type Entry = { if: Condition } & Content;
export type Content = { css?: Record<string, unknown>; vars?: Record<string, unknown>; use?: string[]; when?: Entry[] };

/** `when(condition, content)`: one `when` entry; content may hold its own `when` (Q237). */
export const when = (condition: Condition, content: Content): Entry => ({ if: condition, ...content });

// state conditions: one builder per core state used here (camelCase, Q281)
export const hover: Condition = { state: "hover" };
export const active: Condition = { state: "active" };
export const focusVisible: Condition = { state: "focusVisible" };
export const pressed: Condition = { state: "pressed" };
export const disabled: Condition = { state: "disabled" }; // a core state (Q276); no alias
// the other condition families
export const aria = (attrs: string | Record<string, string>): Condition => ({ aria: attrs });
export const axis = (values: Record<string, string>): Condition => ({ axis: values });
export const mode = (values: Record<string, string>): Condition => ({ mode: values });
export const at = (breakpoint: string): Condition => ({ at: breakpoint });
export const env = (name: string): Condition => ({ env: name });
export const within = (part: string, state: Condition): Condition => ({ within: { part, ...state } });
/** A combination: the keys of every condition in one object, in the order given. */
export const and = (...conditions: Condition[]): Condition => Object.assign({}, ...conditions);

// derivation builders (Q239): the first argument is a path or a builder; nesting appends to one `modifiers` list
type Source = string | Ref;
const derive = (source: Source, modifier: Record<string, unknown>): Ref =>
  typeof source === "string"
    ? { ref: source, modifiers: [modifier] }
    : { ref: source.ref, modifiers: [...(source.modifiers ?? []), modifier] };
export const alpha = (source: Source, amount: number): Ref => derive(source, { alpha: amount });
export const contrast = (source: Source, candidates: Ref[]): Ref => derive(source, { contrast: candidates });

/** A composite (ADR 0002 decision 6): `` tokens`calc(-1 * ${ref("borders.width.thin")})` `` → `{ join: [...] }`. */
export const tokens = (strings: TemplateStringsArray, ...refs: Ref[]): { join: (string | Ref)[] } => ({
  join: strings.flatMap((s, i) => (i < refs.length ? [s, refs[i]] : [s])).filter((p) => p !== ""),
});

/** A light/dark pair (ADR 0002 decision 5, Q283): `[light, dark]` is `{ base: light, modes: { theme: { dark } } }`.
 * The P7 stand-in (copied unchanged) predates it, so the input type widens each domain to accept a pair. */
type Pair = [light: string | number | Ref, dark: string | number | Ref];
type WithPairs<D> = D extends Record<string, infer V> ? Record<string, V | Pair> : D;
/** The one-part shorthand (ADR 0004 d1, Q263): a component without `parts` is its root part. */
type ComponentInput = { parts: Record<string, unknown>; [k: string]: unknown } | { parts?: never; [k: string]: unknown };
const COMPONENT_KEYS = new Set(["axes", "parts", "nests", "$description", "$extensions"]);
const expandComponent = (c: Record<string, unknown>) => {
  if (c.parts) return c;
  const own = Object.fromEntries(Object.entries(c).filter(([k]) => COMPONENT_KEYS.has(k)));
  const root = Object.fromEntries(Object.entries(c).filter(([k]) => !COMPONENT_KEYS.has(k)));
  return { ...own, parts: { root } };
};
type ThemeInput = { [K in keyof Omit<RawThemeStandIn, "format">]: K extends "components" ? Record<string, ComponentInput> : K extends "colors" | "typography" | "layout" | "borders" | "animation"
  ? WithPairs<RawThemeStandIn[K]> : RawThemeStandIn[K] };
const isPair = (v: unknown): v is unknown[] => Array.isArray(v) && v.length === 2;
const pair = (v: unknown[]) => ({ base: v[0], modes: { theme: { dark: v[1] } } });
// `base: [light, dark]` beside children: the base's dark value joins the token's theme table
const expandBasePair = (t: Record<string, unknown>) => {
  if (!isPair(t.base)) return t;
  const [light, dark] = t.base as unknown[];
  const modes = (t.modes ?? {}) as Record<string, Record<string, unknown>>;
  return { ...t, base: light, modes: { ...modes, theme: { ...(modes.theme ?? {}), dark } } };
};
// a pair as a token, or as a token's child (one level: children have no children, ADR 0002 d5)
const expandPairs = (domain: unknown): unknown =>
  domain && typeof domain === "object" && !Array.isArray(domain)
    ? Object.fromEntries(Object.entries(domain).map(([k, v]) => [k,
        isPair(v) ? pair(v)
        : v && typeof v === "object" && !Array.isArray(v) && !("ref" in v)
          ? expandBasePair(Object.fromEntries(Object.entries(v).map(([ck, cv]) => [ck, ck !== "modes" && ck !== "base" && isPair(cv) ? pair(cv) : cv])))
          : v]))
    : domain;
const DOMAINS = ["colors", "typography", "layout", "borders", "animation"] as const; // not effects: shadows and gradients are lists

/** `defineTheme` as ADR 0006 decision 6 describes it: types the object and injects `format: 2`. */
export const defineTheme = (raw: ThemeInput): RawThemeStandIn => {
  const out: Record<string, unknown> = { format: 2, ...raw };
  for (const d of DOMAINS) if (out[d]) out[d] = expandPairs(out[d]);
  if (out.components) out.components = Object.fromEntries(Object.entries(out.components as Record<string, Record<string, unknown>>)
    .map(([n, c]) => [n, expandComponent(c)]));
  return standInDefineTheme(out as RawThemeStandIn);
};

/** `palette` on a role group (ADR 0002 decision 5, Q299, Q306): a number in the group's token, children and mode
 * entries is that palette's step, long form `{ step: n }`. `defineTheme` keeps the short form; `stepForm` (the
 * expansion, `check --expand`) writes the long form and KEEPS `palette` and `{ step }` as grammar. They resolve to
 * `{ ref: "colors.<palette>.<n>" }` on the merged theme (`mergeThemes`, then `resolvePalettes`), so a child theme
 * that swaps `palette` in one line moves every step, also over a parent read from its long form. */
const SKIP = new Set(["palette", "ladder", "scale", "$description", "$extensions"]);
const toSteps = (v: unknown): unknown => {
  if (typeof v === "number") return { step: v };
  if (Array.isArray(v)) return v.map(toSteps);
  if (!v || typeof v !== "object" || "ref" in v || "join" in v || "step" in v) return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SKIP.has(k) ? x : toSteps(x)]));
};
export const stepForm = (colors: Record<string, any> | undefined) => {
  if (!colors) return colors;
  return Object.fromEntries(Object.entries(colors).map(([n, g]) =>
    [n, g && typeof g === "object" && typeof g.palette === "string" ? toSteps(g) : g]));
};

/** Child over parent, recursively: objects merge key by key; a value, a list, a `{ ref }` or a `{ step }` replaces. */
export const mergeThemes = (parent: any, child: any): any => {
  const plain = (x: any) => x && typeof x === "object" && !Array.isArray(x) && !("ref" in x) && !("step" in x) && !("join" in x);
  if (!plain(parent) || !plain(child)) return child === undefined ? parent : child;
  const out: Record<string, unknown> = { ...parent };
  for (const [k, v] of Object.entries(child)) out[k] = k in parent ? mergeThemes(parent[k], v) : v;
  return out;
};

/** `ladder` takes its seed (Q330, ADR 0002 d9/d12): `{ ladder: "#6d28d9" }` is `{ base: "#6d28d9", ladder: true }`.
 * A colour string in `ladder` beside a `base` is an error naming the two forms. Returns a new token. */
export const ladderForm = (tok: any, where = "token"): any => {
  if (!tok || typeof tok !== "object" || typeof tok.ladder !== "string") return tok;
  if ("base" in tok)
    throw new Error(`${where}: \`ladder\` holds a colour string beside a \`base\`; write { base: <colour>, ladder: true } or { ladder: <colour> }`);
  const { ladder, ...rest } = tok;
  return { base: ladder, ladder: true, ...rest };
};

/** The step labels a palette group has: the default ladder's 50-950, or a ladder's `labels` plus its `at` pins. */
const stepsOf = (p: any): Set<string> | undefined => {
  if (!p || typeof p !== "object") return undefined;
  if (p.ladder === true || typeof p.ladder === "string") return new Set(["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"]);
  if (p.ladder && typeof p.ladder === "object")
    return new Set([...(p.ladder.labels ?? []), ...Object.keys(p.ladder.at ?? {})].map(String));
  return undefined;
};

/** Resolve `palette` + `{ step }` on the merged `colors`; a step the palette lacks is an error naming role and label. */
export const resolvePalettes = (colors: Record<string, any> | undefined) => {
  if (!colors) return colors;
  const errors: string[] = [];
  const walk = (v: unknown, role: string, palette: string, path: string): unknown => {
    if (Array.isArray(v)) return v.map((x, i) => walk(x, role, palette, `${path}[${i}]`));
    if (!v || typeof v !== "object") return v;
    if ("step" in v) {
      const n = String((v as any).step), steps = stepsOf(colors[palette]);
      if (!colors[palette]) errors.push(`colors.${role}: palette "${palette}" is not a colour group`);
      else if (steps && !steps.has(n)) errors.push(`colors.${role}${path}: palette "${palette}" has no step ${n}`);
      return { ref: `colors.${palette}.${n}` };
    }
    if ("ref" in v || "join" in v) return v;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SKIP.has(k) ? x : walk(x, role, palette, k === "variants" ? path : `${path}.${k}`)]));
  };
  const out = Object.fromEntries(Object.entries(colors).map(([n, g]) => {
    if (!g || typeof g !== "object" || typeof g.palette !== "string") return [n, g];
    const { palette, ...rest } = g;
    return [n, walk(rest, n, palette, "")];
  }));
  if (errors.length) throw new Error(errors.join("\n"));
  return out;
};
