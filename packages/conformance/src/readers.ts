// The two readers that ship with the suite: the DTCG-shaped JSON file (`refract-json`) and CSS custom properties (`refract-css`). A third-party adapter whose files look like either can pass these to `runTokenConformance`;
// otherwise it writes its own (README). `scalar` is the helper a flat reader needs.
import postcss from "postcss";
import type { AtRule, ChildNode, Container } from "postcss";
import { covers } from "./compare.js";
import type { Combo, ReadEnv, ReadValue, Span, TokenReader } from "./compare.js";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Files = Readonly<Record<string, string | Uint8Array>>;
const text = (f: string | Uint8Array | undefined): string => (f === undefined ? "" : typeof f === "string" ? f : new TextDecoder().decode(f));
const kebab = (s: string): string => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const px = (v: string, rootSize: number): number => { const m = v.match(/^(-?[\d.]+)(px|rem)?$/); if (!m) return NaN; return Number(m[1]) * (m[2] === "rem" ? rootSize : 1); };

/** The text of a scalar value as a `ReadValue`, by the token's kind (a CSS-ish text: `16px`, `200ms`, `1.5`, `#336699`). */
export const scalar = (kind: string, v: string): ReadValue => {
  const t = v.trim();
  if (kind === "color") return { type: "color", text: t };
  if (kind === "time") { const m = t.match(/^(-?[\d.]+)(ms|s)$/); if (m) return { type: "time", value: Number(m[1]) * (m[2] === "s" ? 1000 : 1) }; }
  if (kind === "length") { const m = t.match(/^(-?[\d.]+)(px|rem|em|%)$/); if (m) return { type: "length", value: Number(m[1]), unit: m[2]! }; if (/^-?[\d.]+$/.test(t)) return { type: "number", value: Number(t) }; }
  if (["number", "integer", "fontWeight", "lineHeight", "opacity", "ratio"].includes(kind) && /^-?[\d.]+$/.test(t)) return { type: "number", value: Number(t) };
  if (kind === "easing") return { type: "easing", text: t };
  if (kind === "fontFamily") return { type: "fontFamily", names: t.split(",").map((x) => x.trim().replace(/^['"]|['"]$/g, "")) };
  if (["transition", "gradient", "animation", "keyframes"].includes(kind)) return { type: "opaque" };
  return { type: "text", text: t };
};

// ---- JSON: DTCG 2025.10 shapes, `{ version, rootSize, modes, tokens }`
const colourText = (c: R): string => `color(${c.colorSpace} ${c.components.join(" ")} / ${c.alpha})`;
/** The JSON adapter's components are rounded to 4 decimals: a lossy colour, compared like hex (1 per 8-bit channel). */
const fromDtcg = (kind: string, v: unknown, root: number): ReadValue | undefined => {
  if (v === undefined || v === null) return undefined;
  const o = v as R;
  if (kind === "color") return { type: "color", text: colourText(o), lossy: true };
  if (kind === "length") return { type: "length", value: o.value, unit: o.unit };
  if (kind === "time") return { type: "time", value: o.unit === "s" ? o.value * 1000 : o.value };
  if (kind === "easing") return Array.isArray(v) ? { type: "easing", bezier: v as [number, number, number, number] } : { type: "easing", text: String(v) };
  if (kind === "fontFamily") return { type: "fontFamily", names: Array.isArray(v) ? (v as string[]) : String(v).split(",").map((x) => x.trim()) };
  if (kind === "shadow") {
    const layers = (Array.isArray(v) ? v : [v]) as R[];
    const d = (x: R | undefined): number => (x === undefined ? 0 : x.unit === "rem" ? x.value * root : x.value);
    return { type: "shadow", layers: layers.map((l) => ({ inset: Boolean(l.inset), offsetX: d(l.offsetX), offsetY: d(l.offsetY), blur: d(l.blur), spread: d(l.spread), color: colourText(l.color), lossy: true })) };
  }
  if (["transition", "gradient", "animation", "keyframes"].includes(kind)) return { type: "opaque" };
  if (typeof v === "number") return { type: "number", value: v };
  if (typeof v === "string") return { type: "text", text: v };
  return { type: "opaque" };
};
export const readJson = (files: Files, env: ReadEnv): TokenReader => {
  const base = JSON.parse(text(files["theme.json"]) || "{}") as R;
  // inside an island (`env.scope`, outermost first): each island's file holds what it changes, the innermost wins, the theme's file holds the rest
  const chain = env.scope ?? [];
  const isles = chain.map((n) => JSON.parse(text(files[`scopes/${n}.json`]) || "{}") as R);
  const doc: R = isles.length === 0 ? base : { ...base, tokens: Object.assign({}, base.tokens ?? {}, ...isles.map((i) => i.tokens ?? {})) };
  const fromIsland = (p: string): boolean => isles.some((i) => i.tokens?.[p] !== undefined);
  const root: number = typeof doc.rootSize === "number" ? doc.rootSize : env.rootSize;
  const modeDefault = (m: string): string | boolean | undefined => doc.modes?.[m]?.default ?? env.modes[m]?.default;
  // `responsive` entries (`{ condition: { mode?, at? }, value }`) name breakpoints; the registry gives their px
  const bps = ((doc.registry?.breakpoints ?? []) as R[]).map((b) => ({ name: String(b.name), px: Number(b.px) })).sort((a, b) => a.px - b.px);
  const bp = (n: unknown): number | undefined => (typeof n === "string" ? bps.find((b) => b.name === n)?.px : undefined);
  const atSpan = (a: R): Span | undefined => {
    if (a.only !== undefined) { const i = bps.findIndex((b) => b.name === a.only); return i < 0 ? undefined : { min: bps[i]!.px, ...(bps[i + 1] !== undefined && { max: bps[i + 1]!.px }) }; }
    const min = bp(a.min), max = bp(a.max);
    return { ...(min !== undefined && { min }), ...(max !== undefined && { max }) };
  };
  /** The responsive entry that holds at the asked width under the combination: entries whose width covers the asked one and whose modes hold; the most mode keys, then the last in the printed order (wide to narrow). */
  const responsive = (t: R, at: Combo): { e: R; keys: number } | undefined => {
    const asked = env.when;
    if (asked === undefined) return undefined;
    const holding = ((t.responsive ?? []) as R[]).flatMap((e) => {
      const c = (e.condition ?? {}) as R;
      if (!Object.entries((c.mode ?? {}) as R).every(([k, v]) => (at[k] ?? modeDefault(k)) === v)) return [];
      const span = c.at !== undefined && asked.kind === "at" ? atSpan(c.at as R) : undefined;
      return span !== undefined && covers(span, asked) ? [{ e, keys: Object.keys((c.mode ?? {}) as R).length, span }] : [];
    });
    // core's order (`WhenValue`: wide to narrow, the last that holds wins; among those, the most mode keys): no rule of the reader's own
    return holding.reduce<(typeof holding)[number] | undefined>((best, h) => (best === undefined || h.keys >= best.keys ? h : best), undefined);
  };
  return {
    names: () => Object.keys(doc.tokens ?? {}),
    name: (p) => (doc.tokens?.[p] === undefined ? undefined : p),
    alias: (p) => doc.tokens?.[p]?.alias,
    value(p, combo) {
      const t = doc.tokens?.[p];
      if (!t) return undefined;
      // a token no island holds is the theme's, under the brand set outside the island (Q457: an island re-declares what the brand changes, so none reaches here)
      const at = env.brandAncestor !== undefined && !fromIsland(p) ? { ...combo, brand: env.brandAncestor } : combo;
      // `values` (printed with `modes: true`): one entry per distinct non-default cell, `in` lists the full combinations that hold it; a combination in no entry holds the token's `value`
      const hit = (t.values as R[] | undefined)?.find((e) => (e.in as R[]).some((c) => Object.entries(c).every(([k, v]) => (at[k] ?? modeDefault(k)) === v)));
      // at a width: a responsive entry with modes beats a mode value, which beats a responsive entry with none (a mode entry sits on the element that carries the mode, the width on the root)
      const wide = responsive(t, at);
      const won = wide !== undefined && (wide.keys > 0 || !hit) ? wide.e.value : hit ? hit.value : t.value;
      return fromDtcg(env.kinds[p]!, won, root);
    },
  };
};

// ---- CSS custom properties
// A stopgap (ADR 0010 d10: the real check reads the files in a browser). This emulates the part of the cascade the token layer uses: layer order (unlayered beats layered), selector specificity (a `[data-x="y"]` or `:root`
// counts one; each selector of a list on its own), source order, `var(--n, fallback)` with the toggle trick (`initial` takes the fallback), and the mode binding's media feature when `via: "media"`.
interface Decl { prop: string; value: string; layer: number; spec: number; order: number }
/** A query length in px (em and rem at 16: a media query reads the browser's initial size). */
const queryPx = (n: string, unit: string): number => Number(n) * (unit === "px" ? 1 : 16);
const LEN = "(-?[\\d.]+)(px|em|rem)";
const EDGE = 0.02; // `(max-width: 639.98px)` is `< 640px`: an inclusive bound of the printed form is exclusive at +0.02
const round2 = (x: number): number => Math.round(x * 100) / 100;
const RANGE = new RegExp(`^\\(\\s*(?:${LEN}\\s*(<=|<)\\s*width\\s*(?:(<=|<)\\s*${LEN}\\s*)?|width\\s*(>=|>|<=|<)\\s*${LEN})\\s*\\)$`);
const REVERSED = new RegExp(`^\\(\\s*${LEN}\\s*(>=|>)\\s*width\\s*\\)$`);
/**
 * The width a media query text asks for: one span for each alternative of a comma list (OR-ed), each alternative's width features intersected; `other` holds the features that are not widths (a mode's media feature) and
 * `unread` the forms of width this reader has no form for (`not (...)`, a width test it cannot parse). Read: `min-width` and `max-width` (inclusive: exclusive at +0.02), `width >= <` / `<=` / `>` forms, reversed forms (`640px <= width`,
 * `640px > width`), a range (`a <= width < b`); lengths in px, em and rem (em and rem at 16).
 */
const widthOf = (query: string): { spans: Span[]; other: string[]; unread: string[] } => {
  const other: string[] = [], unread: string[] = [];
  const spans: Span[] = [];
  const alternatives: string[] = [];
  { let depth = 0, from = 0; for (const [i, ch] of [...query].entries()) { if (ch === "(") depth++; else if (ch === ")") depth--; else if (ch === "," && depth === 0) { alternatives.push(query.slice(from, i)); from = i + 1; } } alternatives.push(query.slice(from)); }
  for (const alt of alternatives) {
    let min = 0, max = Infinity, ok = true;
    const at = (lo?: number, hi?: number): void => { if (lo !== undefined) min = Math.max(min, lo); if (hi !== undefined) max = Math.min(max, hi); };
    if (/\bnot\b/.test(alt.replace(/\([^()]*\)/g, ""))) { unread.push(alt.trim()); continue; }
    for (const f of alt.match(/\([^()]*\)/g) ?? []) {
      let m: RegExpMatchArray | null;
      const len = (n: string, u: string): number => queryPx(n, u);
      if ((m = f.match(new RegExp(`^\\(\\s*min-width:\\s*${LEN}\\s*\\)$`)))) at(len(m[1]!, m[2]!));
      else if ((m = f.match(new RegExp(`^\\(\\s*max-width:\\s*${LEN}\\s*\\)$`)))) at(undefined, round2(len(m[1]!, m[2]!) + EDGE));
      else if ((m = f.match(RANGE))) {
        if (m[1] !== undefined) { // `a < width` or `a <= width [< b]`
          at(m[3] === "<=" ? len(m[1], m[2]!) : round2(len(m[1], m[2]!) + EDGE));
          if (m[4] !== undefined) at(undefined, m[4] === "<" ? len(m[5]!, m[6]!) : round2(len(m[5]!, m[6]!) + EDGE));
        } else { // `width <op> b`
          const b = len(m[8]!, m[9]!);
          if (m[7] === ">=") at(b); else if (m[7] === ">") at(round2(b + EDGE)); else if (m[7] === "<") at(undefined, b); else at(undefined, round2(b + EDGE));
        }
      } else if ((m = f.match(REVERSED))) { const b = len(m[1]!, m[2]!); if (m[3] === ">") at(undefined, b); else at(undefined, round2(b + EDGE)); }
      else if (/width/.test(f)) { unread.push(f); ok = false; }
      else other.push(f);
    }
    if (ok && min < max) spans.push({ ...(min > 0 && { min }), ...(max < Infinity && { max }) });
  }
  return { spans, other, unread };
};
/** The spans two lists of alternatives allow together (every pair intersected, an empty one dropped): nested `@media` blocks. */
const both = (a: readonly Span[], b: readonly Span[]): Span[] =>
  a.flatMap((x) => b.flatMap((y) => { const min = Math.max(x.min ?? 0, y.min ?? 0), max = Math.min(x.max ?? Infinity, y.max ?? Infinity); return min < max ? [{ ...(min > 0 && { min }), ...(max < Infinity && { max }) }] : []; }));
const layerParts = (a: AtRule): string[] => a.params.split(",").map((x) => x.trim()).filter((x) => x !== "");
const specificity = (selector: string): number => {
  const sel = selector.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, ""); // :where() counts nothing
  return (sel.match(/\[[^\]]*\]/g)?.length ?? 0) + (sel.match(/:root/g)?.length ?? 0);
};
/** A selector of the token layer as conditions on the attributes: `:root`, `[data-p-x="v"]`, `[data-p-x]`, and `:not(:where(...))` of either. Undefined for a selector this reader does not know. */
type Cond = { attr: string; value?: string; negate: boolean };
const conditions = (selector: string): Cond[] | undefined => {
  const out: Cond[] = [];
  let rest = selector.trim();
  rest = rest.replace(/:not\(:where\(\[data-[\w]+-([\w-]+)(?:="([^"]*)")?\]\)\)/g, (_m, a: string, v: string | undefined) => { out.push({ attr: a, ...(v !== undefined && { value: v }), negate: true }); return ""; });
  rest = rest.replace(/\[data-[\w]+-([\w-]+)(?:="([^"]*)")?\]/g, (_m, a: string, v: string | undefined) => { out.push({ attr: a, ...(v !== undefined && { value: v }), negate: false }); return ""; });
  rest = rest.replace(/:root/g, "").trim();
  return rest === "" ? out : undefined;
};
/** An island's copy of a mode block: the island's attribute, then the block's selector. */
const ISLAND = /^\[data-[\w]+-brand="([^"]*)"\] :where\((.*)\)$/;
/** A selector that should set tokens and can't be read: no form known here, and no class (a part's own rules are not the token layer's). */
const unreadable = (selector: string): boolean => {
  const inner = ISLAND.exec(selector.trim())?.[2] ?? selector;
  return conditions(inner) === undefined && !selector.replace(/"[^"]*"/g, "").includes(".");
};
export interface CssOptions {
  /** How a mode value is selected: the attribute blocks (`[data-<prefix>-<mode>="<value>"]`, default) or the binding's media feature (`@media (prefers-color-scheme: <value>)`). */
  via?: "attribute" | "media";
}
export const readCssVariables = (files: Files, env: ReadEnv, opts: CssOptions = {}): TokenReader => {
  const via = opts.via ?? "attribute";
  const chain = env.scope ?? [];
  const root = postcss.parse([text(files["theme.css"]), ...chain.map((n) => text(files[`scopes/${n}.css`]))].join("\n"));
  const layerOrder: string[] = [];
  const rank = (name: string): number => { let i = layerOrder.indexOf(name); if (i < 0) { layerOrder.push(name); i = layerOrder.length - 1; } return i; };
  root.walkAtRules("layer", (a) => { if (a.nodes === undefined) layerParts(a).forEach(rank); }); // the statement fixes the order
  // a declaration under `@media`: its widths (the alternatives of the query, nested blocks intersected) and its other features (a mode's media). A declaration under `@container` is not a token's (tokens take breakpoints only) and is not read.
  const decls: { sel: string; media: string[]; spans: Span[]; d: Decl }[] = [];
  const problems = new Set<string>();
  const tokenNames = new Set(Object.keys(env.kinds).map((p) => env.variableName(p)));
  let order = 0;
  const walk = (node: Container<ChildNode>, layer: number, media: string[], spans: Span[]): void => {
    node.each((n) => {
      if (n.type === "atrule") {
        if (n.name === "layer" && n.nodes) walk(n, rank(n.params.trim()), media, spans);
        else if (n.name === "media" && n.nodes) {
          const w = widthOf(n.params);
          w.unread.forEach((u) => problems.add(u));
          walk(n, layer, [...media, ...w.other], both(spans, w.spans));
        } else if (n.name === "container") return;
        else if (n.nodes) walk(n, layer, media, spans);
      } else if (n.type === "rule") {
        n.each((c) => {
          if (c.type !== "decl" || !c.prop.startsWith("--")) return;
          // each selector of a list matches on its own, with its own specificity
          for (const sel of n.selectors) {
            if (tokenNames.has(c.prop) && unreadable(sel)) problems.add(`the selector ${sel}`);
            decls.push({ sel, media, spans, d: { prop: c.prop, value: c.value, layer, spec: specificity(sel), order } });
          }
          order++;
        });
      }
    });
  };
  walk(root, Number.POSITIVE_INFINITY, [], [{}]); // unlayered = beats every layer; no `@media`: one span, every width
  /** Whether a declaration's width conditions hold at the asked width (`env.when`): one of its alternatives covers the asked range (no asked width: only an unbounded one does). */
  const asked = env.when?.kind === "at" ? env.when : undefined;
  const widthHolds = (spans: readonly Span[]): boolean => spans.some((s) => covers(s, asked));
  const nameOf = (p: string): string => env.variableName(p);
  const cache = new Map<string, Map<string, string>>();
  /**
   * Inside islands (`env.scope`, outermost first): one element per level, each nested in the last. The root element (`:root`) carries nothing; a brand-mode value set outside (`env.brandAncestor`) is an element of its own; each island's scope
   * element carries the brand attribute with the island's name (island and brand mode share the attribute, so an island element never also carries the brand value); the page's element inside the last carries the combination's modes.
   * A custom property is computed on the element that declares it (a toggle it reads is the one in force there), and an element inherits what it does not declare: this is what the island's copies of the mode blocks exist for.
   */
  const scoped = (combo: Combo): Map<string, string> => {
    const inner = new Map(Object.entries(combo).map(([k, v]) => [kebab(k), kebab(String(v))] as const));
    interface El { attrs: Map<string, string>; root: boolean; above: Set<string> }
    const levels: El[] = [{ attrs: new Map(), root: true, above: new Set() }];
    const names = [...(env.brandAncestor === undefined ? [] : [env.brandAncestor]), ...chain];
    for (const n of names) levels.push({ attrs: new Map([["brand", n]]), root: false, above: new Set() });
    levels.push({ attrs: inner, root: false, above: new Set() });
    levels.forEach((l, i) => { for (const a of levels.slice(0, i)) { const v = a.attrs.get("brand"); if (v !== undefined) l.above.add(v); } });
    const holds = (c: Cond, el: El): boolean => (c.value === undefined ? el.attrs.has(c.attr) : el.attrs.get(c.attr) === c.value) !== c.negate;
    const matches = (sel: string, el: El): boolean => {
      const brand = ISLAND.exec(sel.trim());
      if (brand !== null) { const c = conditions(brand[2]!); return el.above.has(brand[1]!) && c !== undefined && c.every((x) => holds(x, el)); }
      if (sel.includes(":root") && !el.root) return false;
      const c = conditions(sel);
      return c !== undefined && c.every((x) => holds(x, el));
    };
    let inherited = new Map<string, string>();
    for (const el of levels) {
      const winners = new Map<string, Decl>();
      for (const { sel, media, spans, d } of decls) {
        if (media.length > 0 || !widthHolds(spans) || !matches(sel, el)) continue;
        const cur = winners.get(d.prop);
        if (!cur || d.layer > cur.layer || (d.layer === cur.layer && (d.spec > cur.spec || (d.spec === cur.spec && d.order > cur.order)))) winners.set(d.prop, d);
      }
      const raw = new Map([...inherited, ...[...winners].map(([k, v]) => [k, v.value] as const)]);
      // an invalid custom property reads as `initial` below
      inherited = new Map([...inherited, ...[...winners].map(([k, v]) => [k, substitute(v.value, raw) ?? "initial"] as const)]);
    }
    return inherited;
  };
  const declsFor = (combo: Combo): Map<string, string> => {
    if (chain.length > 0) return scoped(combo);
    const key = JSON.stringify(combo);
    const hit = cache.get(key);
    if (hit) return hit;
    // the attributes the page would carry: a string mode as its kebab value, an on/off mode as "true" / "false"; with `via: "media"` the media-bound mode carries none
    const mediaValues = new Set(decls.flatMap((x) => x.media.map((m) => m.match(/:\s*([\w-]+)\s*\)/)?.[1]).filter((v): v is string => v !== undefined)));
    const attr = new Map(Object.entries(combo).map(([k, v]) => [kebab(k), kebab(String(v))] as const).filter(([, v]) => via === "attribute" || !mediaValues.has(v)));
    const values = new Set(Object.values(combo).map((v) => kebab(String(v))));
    const holds = (c: Cond): boolean => (c.value === undefined ? attr.has(c.attr) : attr.get(c.attr) === c.value) !== c.negate;
    const winners = new Map<string, Decl>();
    for (const { sel, media, spans, d } of decls) {
      const conds = conditions(sel);
      if (conds === undefined || !conds.every(holds) || !widthHolds(spans)) continue;
      // a media feature applies when its value is one of the combination's mode values (`(prefers-color-scheme: dark)` with theme = dark), and only with `via: "media"`
      if (media.length > 0 && (via === "attribute" || !media.every((m) => { const v = m.match(/:\s*([\w-]+)\s*\)/)?.[1]; return v !== undefined && values.has(v); }))) continue;
      const cur = winners.get(d.prop);
      if (!cur || d.layer > cur.layer || (d.layer === cur.layer && (d.spec > cur.spec || (d.spec === cur.spec && d.order > cur.order)))) winners.set(d.prop, d);
    }
    const merged = new Map([...winners].map(([k, v]) => [k, v.value]));
    cache.set(key, merged);
    return merged;
  };
  // var(--n, fallback): the declaration's value, or the fallback when it is `initial`, absent or invalid. A toggle is `initial` (on: its fallback is used) or `var(--_,)` (off: empty).
  // A `var()` with no fallback over nothing makes the whole value invalid, as in CSS: a toggle written `var(--_)` (the comma lost) is on, not off. `undefined`: invalid.
  const substitute = (v: string, decls_: Map<string, string>, depth = 0): string | undefined => {
    let out = "";
    for (let i = 0; i < v.length; i++) {
      if (!v.startsWith("var(", i)) { out += v[i]; continue; }
      let d = 0, j = i + 3, comma = -1;
      for (; j < v.length; j++) {
        if (v[j] === "(") d++;
        else if (v[j] === ")" && --d === 0) break;
        else if (v[j] === "," && d === 1 && comma < 0) comma = j;
      }
      const n = v.slice(i + 4, comma < 0 ? j : comma).trim();
      const got = decls_.get(n);
      let sub = depth > 30 ? "UNRESOLVED" : got === undefined || got === "initial" ? undefined : substitute(got, decls_, depth + 1);
      if (sub === undefined && comma >= 0) sub = substitute(v.slice(comma + 1, j), decls_, depth + 1);
      if (sub === undefined) return undefined;
      out += sub;
      i = j;
    }
    return out.replace(/\s+/g, " ").trim();
  };
  const resolve = (v: string, decls_: Map<string, string>): string => substitute(v, decls_) ?? "";
  const layersOf = (s: string): string[][] => {
    const parts: string[] = [];
    let depth = 0, from = 0;
    for (const [i, ch] of [...s].entries()) {
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      else if (ch === "," && depth === 0) { parts.push(s.slice(from, i).trim()); from = i + 1; }
    }
    parts.push(s.slice(from).trim());
    return parts.map((l) => l.match(/\w+\([^)]*\)|\S+/g) ?? []);
  };
  const known = new Set(decls.map((x) => x.d.prop));
  const byName = new Map(Object.keys(env.kinds).map((p) => [nameOf(p), p]));
  // a keyframes token has no variable: it is an `@keyframes <prefix>-<name>` block (the `name` reference form, ADR 0008 decision 3), present when that block is
  const frames = new Set<string>();
  root.walkAtRules("keyframes", (a) => void frames.add(a.params.trim()));
  const frameName = (p: string): string => [env.prefix, p.split(".").slice(2).map(kebab).join("-")].filter((x) => x !== "").join("-");
  const framed = (p: string): boolean => env.kinds[p] === "keyframes" && frames.has(frameName(p));
  return {
    problems: () => [...problems],
    names: () => [...[...known].map((n) => byName.get(n)), ...Object.keys(env.kinds).filter(framed)].filter((p): p is string => p !== undefined),
    name: (p) => (known.has(nameOf(p)) ? nameOf(p) : framed(p) ? frameName(p) : undefined),
    value(p, combo) {
      if (framed(p)) return { type: "opaque" };
      const ds = declsFor(combo);
      const raw = ds.get(nameOf(p));
      if (raw === undefined) return undefined;
      const v = resolve(raw, ds);
      const kind = env.kinds[p]!;
      if (kind === "shadow") {
        return {
          type: "shadow",
          layers: layersOf(v).map((f) => {
            const inset = f[0] === "inset" ? 1 : 0;
            const lens = f.slice(inset, f.length - 1).map((x) => px(x, env.rootSize));
            return { inset: inset === 1, offsetX: lens[0]!, offsetY: lens[1]!, blur: lens[2] ?? 0, spread: lens[3] ?? 0, color: f[f.length - 1]! };
          }),
        };
      }
      return scalar(kind, v);
    },
  };
};
