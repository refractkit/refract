// The utilities block (step 222, Q1233, ADR 0002 decision 13, ADR 0007 decision 4 and 6, ADR 0008 `catalogue`): 0.1's `utilities` is a map of categories (spacing, colors, typography, borders, effects, motion, sizing, aspect, layout,
// interaction), each `true` or its options; 0.2's is a map of families (spacing, colors, radii, typography, borders, shadows, filters, opacity, motion, sizing, layout, interaction), each `true` or its settings.
//  - A 0.1 category is cut into the 0.2 families that own its properties (`effects` is shadows, filters, opacity and layout's `z`; `aspect` and `layout` are layout; the insets of `spacing` are layout's). `families` (a list, or a map with
//    `false` to leave one out) is `include.properties` (the catalogue's short name, or the CSS property where a short has a hyphen); a category's or a family's `include` / `exclude` are 0.2's token narrowing.
//  - `states` is sorted by what each name is: a state (`hover`, `focus-visible` as `focusVisible`), an aria or data state (the alias 220a writes, `group-<alias>` for a group form), an `env` (`print`, `rtl`, `ltr`, `motion-reduce` as
//    `reduced-motion`), or a registry mode value (`modes`). `peer-` and `motion-safe` are cut and listed. `breakpoints` is `at`, `containers` is `containers`, `stack` is the scan (0.2 prints a stacked class when the content
//    scan finds it or `keep` names it) and is listed. Every class 0.1 made is listed (`oldNames`) and read against the written block (`keepName`): it has a 0.2 class, or a reason.
//  - Two classes with one name are settled here (`settleNames`): the second token leaves its family, so the written theme builds.
//  - The class names change (`<prefix>-utilities-padding-md` is `<prefix>-p-md`), so each category is one `utility` item with the names, and so is each thing 0.2 cannot say per 0.1 family.
import { ARIA_ATTRIBUTE_STATE } from "@refractkit/core/build";
import { isObj } from "../path.js";
import { DEFAULT_BREAKPOINTS, stateCondition } from "./conditions.js";
import type { AliasBook } from "./conditions.js";
import type { Ctx, Dict, UtilityNames } from "../types.js";

const OLD = "<was>-utilities-";
const NEW = "<prefix>-";

/**
 * One 0.1 family: its category, the 0.2 family that owns it, the entry of `include.properties` that names its property (the catalogue's short, or the CSS property where the short has a hyphen), and either the stem of its
 * classes (a token family: `<stem>-<token>`, `<stem>` for a token at the root of the scale) or the class each 0.1 keyword has now (a keyword family). `gone` lists the classes 0.1 made that 0.2's catalogue does not.
 */
export interface Row {
  cat: string;
  name: string;
  fam: string;
  prop: string;
  stem?: string;
  /** The slot of the scale the family reads (`fontSize`): the key of a per-domain token list, and the scales a category narrowing is keyed by. */
  slot?: string;
  /** A keyword family: the 0.1 keyword and the class it is in 0.2. */
  words?: Record<string, string>;
  gone?: string[];
  /** What else changed about its classes (a keyword's value). */
  note?: string;
}
const tok = (cat: string, name: string, fam: string, prop: string, stem: string, slot: string, extra: Partial<Row> = {}): Row => ({ cat, name, fam, prop, stem, slot, ...extra });
const same = (prefix: string, ...kw: string[]): Record<string, string> => Object.fromEntries(kw.map((k) => [k, `${prefix}${k}`]));
const kws = (cat: string, name: string, fam: string, prop: string, words: Record<string, string>, gone: string[] = []): Row => ({ cat, name, fam, prop, words, ...(gone.length > 0 && { gone }) });
const sided = (cat: string, name: string, shorts: string): Row[] =>
  ["", "-x", "-y", "-top", "-right", "-bottom", "-left", "-start", "-end"].map((sfx, i) => tok(cat, `${name}${sfx}`, "spacing", shorts.split(",")[i]!, shorts.split(",")[i]!, "spacing"));
const SCREEN = "its screen is 100vh in 0.2 (0.1: 100dvh), so the class is as tall as the large viewport on a phone with a collapsing address bar";

const SIZE_WORDS = ["full", "screen", "auto", "min", "max", "fit"];
const AUTO_ROWS = ["margin", "margin-x", "margin-y", "margin-top", "margin-right", "margin-bottom", "margin-left", "margin-start", "margin-end", "inset", "inset-x", "inset-y", "top", "right", "bottom", "left", "inset-start", "inset-end"];
/** The keyword classes 0.1 made beside the tokens of a family (only with `keywords: true`). 0.2 writes the same word after its own stem. */
const OLD_WORDS: Readonly<Record<string, readonly string[]>> = {
  ...Object.fromEntries(AUTO_ROWS.map((r) => [r, ["auto"]])),
  w: [...SIZE_WORDS, "1-2", "1-3", "2-3", "1-4", "3-4"],
  h: SIZE_WORDS,
  "min-w": SIZE_WORDS,
  "max-w": SIZE_WORDS,
  "min-h": SIZE_WORDS,
  "max-h": SIZE_WORDS,
  transition: ["none"],
};
const COLOUR_WORDS = ["current", "inherit", "transparent"];
/** The keyword classes 0.2 makes beside the tokens of a row (a token of one of these names meets it). Read against the published catalogue by a test. */
export const NEW_WORDS: Readonly<Record<string, readonly string[]>> = {
  ...Object.fromEntries(AUTO_ROWS.map((r) => [r, ["auto"]])),
  background: COLOUR_WORDS,
  text: COLOUR_WORDS,
  border: COLOUR_WORDS,
  rounded: ["full", "none"],
  shadow: ["none"],
  z: ["auto"],
  aspect: ["auto", "square", "video"],
  transition: ["none"],
  w: [...SIZE_WORDS, "1-2", "1-3", "2-3", "1-4", "3-4"],
  h: SIZE_WORDS,
  "min-w": SIZE_WORDS,
  "max-w": ["full", "screen", "min", "max", "fit", "none"],
  "min-h": SIZE_WORDS,
  "max-h": ["full", "screen", "min", "max", "fit", "none"],
};

/** The 0.1 catalogue as 0.2 owns it, in 0.1's own order (core's catalogue is the truth: `test/utilities-catalogue.test.ts` reads every row against it). */
export const ROWS: readonly Row[] = [
  ...sided("spacing", "padding", "p,px,py,pt,pr,pb,pl,ps,pe"),
  ...sided("spacing", "margin", "m,mx,my,mt,mr,mb,ml,ms,me"),
  tok("spacing", "gap", "spacing", "gap", "gap", "spacing"),
  tok("spacing", "gap-x", "spacing", "columnGap", "gap-x", "spacing"),
  tok("spacing", "gap-y", "spacing", "rowGap", "gap-y", "spacing"),
  tok("spacing", "inset", "layout", "inset", "inset", "spacing"),
  tok("spacing", "inset-x", "layout", "insetInline", "inset-x", "spacing"),
  tok("spacing", "inset-y", "layout", "insetBlock", "inset-y", "spacing"),
  tok("spacing", "top", "layout", "top", "top", "spacing"),
  tok("spacing", "right", "layout", "right", "right", "spacing"),
  tok("spacing", "bottom", "layout", "bottom", "bottom", "spacing"),
  tok("spacing", "left", "layout", "left", "left", "spacing"),
  tok("spacing", "inset-start", "layout", "start", "start", "spacing"),
  tok("spacing", "inset-end", "layout", "end", "end", "spacing"),
  tok("colors", "background", "colors", "bg", "bg", "colors"),
  tok("colors", "text", "colors", "text", "text", "colors"),
  tok("colors", "border", "colors", "border", "border", "colors"),
  tok("typography", "font-size", "typography", "text", "text", "fontSize"),
  tok("typography", "font-weight", "typography", "font", "font", "fontWeight"),
  tok("typography", "line-height", "typography", "leading", "leading", "lineHeight"),
  tok("typography", "letter-spacing", "typography", "tracking", "tracking", "letterSpacing"),
  tok("typography", "font-family", "typography", "font", "font", "fontFamily"),
  kws("typography", "text-transform", "typography", "textTransform", same("", "uppercase", "lowercase", "capitalize", "normal-case")),
  kws("typography", "text-decoration", "typography", "textDecorationLine", same("", "underline", "overline", "line-through", "no-underline")),
  kws("typography", "font-style", "typography", "fontStyle", same("", "italic", "not-italic")),
  kws("typography", "white-space", "typography", "whiteSpace", same("whitespace-", "normal", "nowrap", "pre", "pre-line", "pre-wrap", "break-spaces")),
  tok("borders", "rounded", "radii", "rounded", "rounded", "radius"),
  tok("borders", "border-width", "borders", "border", "border", "width", { note: "border-width: the class also sets border-style: solid (0.1 set the width only), so a border shows where nothing set a style" }),
  tok("effects", "shadow", "shadows", "shadow", "shadow", "shadow"),
  tok("effects", "opacity", "opacity", "opacity", "opacity", "opacity"),
  tok("effects", "z", "layout", "z", "z", "zIndex"),
  tok("effects", "blur", "filters", "blur", "blur", "blur"),
  tok("effects", "backdrop-blur", "filters", "backdropFilter", "backdrop-blur", "blur"),
  tok("motion", "transition", "motion", "transition", "transition", "transitions"),
  tok("motion", "duration", "motion", "duration", "duration", "duration"),
  tok("motion", "ease", "motion", "ease", "ease", "easing"),
  tok("motion", "delay", "motion", "delay", "delay", "delay"),
  tok("sizing", "w", "sizing", "w", "w", "sizes"),
  tok("sizing", "h", "sizing", "h", "h", "sizes", { note: `h-screen: ${SCREEN}` }),
  tok("sizing", "min-w", "sizing", "minWidth", "min-w", "sizes"),
  tok("sizing", "max-w", "sizing", "maxWidth", "max-w", "sizes", { gone: ["max-w-auto"] }),
  tok("sizing", "min-h", "sizing", "minHeight", "min-h", "sizes", { note: `min-h-screen: ${SCREEN}` }),
  tok("sizing", "max-h", "sizing", "maxHeight", "max-h", "sizes", { gone: ["max-h-auto"], note: `max-h-screen: ${SCREEN}` }),
  tok("aspect", "aspect", "layout", "aspect", "aspect", "aspectRatio"),
  kws("layout", "display", "layout", "display", { ...same("", "block", "inline-block", "inline", "flex", "inline-flex", "grid", "inline-grid", "contents"), hidden: "hidden" }),
  kws("layout", "position", "layout", "position", same("", "static", "relative", "absolute", "fixed", "sticky")),
  kws("layout", "overflow", "layout", "overflow", same("overflow-", "auto", "hidden", "visible", "scroll", "clip")),
  kws("layout", "flex", "layout", "flexDirection", { row: "flex-row", col: "flex-col", "row-reverse": "flex-row-reverse", "col-reverse": "flex-col-reverse" }),
  kws("layout", "flex", "layout", "flexWrap", { wrap: "flex-wrap", nowrap: "flex-nowrap" }),
  kws("layout", "flex", "layout", "flex", { "1": "flex-1", auto: "flex-auto", none: "flex-none" }),
  kws("layout", "flex", "layout", "flexGrow", { grow: "grow" }),
  kws("layout", "flex", "layout", "flexShrink", { "shrink-0": "shrink-0" }),
  kws("layout", "items", "layout", "alignItems", same("items-", "start", "end", "center", "baseline", "stretch")),
  kws("layout", "justify", "layout", "justifyContent", { ...same("justify-", "start", "end", "center", "between", "around", "evenly") }),
  kws("layout", "self", "layout", "alignSelf", same("self-", "auto", "start", "end", "center", "stretch")),
  kws("layout", "text-align", "typography", "textAlign", same("text-", "start", "end", "left", "center", "right", "justify")),
  kws("layout", "visibility", "layout", "visibility", same("", "visible", "invisible", "collapse")),
  kws("layout", "object-fit", "layout", "objectFit", same("object-", "contain", "cover", "fill", "none", "scale-down")),
  kws("interaction", "cursor", "interaction", "cursor", same("cursor-", "auto", "default", "pointer", "wait", "text", "move", "not-allowed", "grab", "grabbing"), ["cursor-auto", "cursor-wait", "cursor-text", "cursor-move", "cursor-grab", "cursor-grabbing"]),
  kws("interaction", "pointer-events", "interaction", "pointerEvents", same("pointer-events-", "none", "auto")),
  kws("interaction", "user-select", "interaction", "userSelect", same("select-", "none", "text", "all", "auto"), ["select-auto"]),
];
const CATEGORIES: readonly string[] = ["spacing", "colors", "typography", "borders", "effects", "motion", "sizing", "aspect", "layout", "interaction"];
/** The 0.2 families a 0.1 category leaves whole when every row of it is selected (0.2's family has nothing more): the others list their properties. */
const WHOLE: ReadonlySet<string> = new Set(["spacing", "interaction"]);
const FAMILY_ORDER = ["spacing", "colors", "radii", "typography", "borders", "shadows", "filters", "opacity", "motion", "sizing", "layout", "interaction"];

/** What a 0.1 state name is in 0.2. */
type StateName = { to: "states"; name: string } | { to: "env"; name: string } | { to: "modes"; name: string } | { cut: string };

/** The mode values the 0.1 theme names: a token's `modes` table, and the top-level `modes` registry (a list or a map). */
function modeValues(old: Dict): Map<string, string[]> {
  const out = new Map<string, Set<string>>();
  const add = (m: string, v: string): void => void out.set(v, (out.get(v) ?? new Set()).add(m));
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (isObj(v))
      for (const [k, x] of Object.entries(v)) {
        if (k === "modes" && isObj(x)) for (const [m, t] of Object.entries(x)) for (const val of isObj(t) ? Object.keys(t) : []) add(m, val);
        // the list form: `{ mode: "dark" }` is a value of the theme mode, `{ mode: "size.sm" }` of the mode size
        if (k === "mode") for (const mv of Array.isArray(x) ? x : [x]) if (typeof mv === "string") add(mv.includes(".") ? mv.slice(0, mv.indexOf(".")) : "theme", mv.includes(".") ? mv.slice(mv.indexOf(".") + 1) : mv);
        walk(x);
      }
  };
  for (const [k, v] of Object.entries(old)) if (k !== "utilities") walk(v);
  const reg = old["modes"];
  // a list registry names the values of the theme mode
  if (Array.isArray(reg)) for (const v of reg) if (typeof v === "string") add("theme", v);
  if (isObj(reg)) for (const [m, vals] of Object.entries(reg)) for (const v of Array.isArray(vals) ? vals : isObj(vals) ? Object.keys(vals) : []) if (typeof v === "string") add(m, v);
  return new Map([...out].map(([v, ms]) => [v, [...ms]]));
}

/** The entries of `own` that `outer` allows (a token path under one of its entries, or the entry above it). */
const narrower = (own: string[], outer: string[]): string[] => [...new Set([...own.filter((p) => outer.some((o) => p === o || p.startsWith(`${o}.`))), ...outer.filter((o) => own.some((p) => o.startsWith(`${p}.`)))])];
const statesOf = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
/** Every `states` string a theme's utilities name (a category's, and a family's). */
function allStates(u: Dict): string[] {
  const out: string[] = [];
  for (const c of Object.values(u)) {
    if (!isObj(c)) continue;
    out.push(...statesOf(c["states"]));
    if (isObj(c["families"])) for (const f of Object.values(c["families"])) if (isObj(f)) out.push(...statesOf(f["states"]));
  }
  return out;
}

/** Notes the aria and data states the utilities name, before the aliases are named (the order of 0.1's states: the recipes' first, as `scanStates` met them). */
export function registerUtilityStates(old: Dict, book: AliasBook): void {
  const u = old["utilities"];
  if (!isObj(u)) return;
  for (const s of allStates(u)) {
    const bare = s.startsWith("group-") ? s.slice(6) : s;
    const c = stateCondition(bare);
    if (c !== undefined && (c["aria"] !== undefined || c["data"] !== undefined)) book.register(bare, c);
  }
}

/** The names 0.1's scale of a slot has (`base`, a token's path joined by `-`), from the 0.1 theme: a colour has its four generated tones too. An estimate for a ladder or named tones. */
function oldScaleNames(old: Dict, slot: string, withTones = true): string[] {
  const node = slot === "colors" ? old["colors"] : Object.entries(old).filter(([k]) => k !== "utilities").map(([, v]) => (isObj(v) ? v[slot] : undefined)).find((v) => v !== undefined);
  const out: string[] = [];
  const TONES = ["light", "lighter", "dark", "darker"];
  // 0.1 lower-cases a token's name in a class (brandPrimary is brandprimary); only a palette's own colour has the four generated tones, not a variant of it
  const add = (path: string[], tones = true): void => {
    const name = path.length === 0 ? "base" : path.join("-");
    out.push(name, ...(slot === "colors" && tones && withTones ? TONES.map((t) => `${name}-${t}`) : []));
  };
  if (node === undefined) return [];
  const walk = (n: unknown, path: string[]): void => {
    if (!isObj(n)) return add(path);
    const variants = isObj(n["variants"]) ? (n["variants"] as Dict) : undefined;
    if ("base" in n || variants !== undefined) {
      add(path);
      for (const k of Object.keys(variants ?? {})) add([...path, k.toLowerCase()], false);
      return;
    }
    // a domain's recipes are no tokens
    for (const [k, v] of Object.entries(n)) if (path.length > 0 || k !== "recipes") walk(v, [...path, k.toLowerCase()]);
  };
  walk(node, []);
  if (slot === "spacing" && !out.includes("none")) out.push("none");
  return [...new Set(out)];
}
/** The tokens of a scale whose name has a capital: 0.1 lower-cases it in a class (brandPrimary is brandprimary), 0.2 kebab-cases it (brand-primary). */
function camelTokens(old: Dict, slot: string): { token: string; was: string; now: string }[] {
  const node = slot === "colors" ? old["colors"] : Object.entries(old).filter(([k]) => k !== "utilities").map(([, v]) => (isObj(v) ? v[slot] : undefined)).find((v) => v !== undefined);
  const out: { token: string; was: string; now: string }[] = [];
  const walk = (n: unknown, path: string[]): void => {
    if (!isObj(n)) return;
    for (const [k, v] of Object.entries(n)) {
      if (["base", "variants", "modes", "unit", "ref", "value"].includes(k)) continue;
      const p = [...path, k];
      if (/[A-Z]/.test(k)) out.push({ token: p.join("."), was: p.map((x) => x.toLowerCase()).join("-"), now: p.map(kebabOf).join("-") });
      walk(v, p);
    }
    if (isObj(n["variants"])) for (const k of Object.keys(n["variants"] as Dict)) if (/[A-Z]/.test(k)) out.push({ token: [...path, k].join("."), was: [...path, k].map((x) => x.toLowerCase()).join("-"), now: [...path, k].map(kebabOf).join("-") });
  };
  walk(node, []);
  return out;
}

/** A 0.1 class of a category, without `<prefix>-utilities-`: the condition prefix (`md-hover-`, or none) and the bare class (`padding-sm`). */
interface OldClass {
  prefix: string;
  base: string;
}

/** The classes 0.1 printed for a category: each family's tokens and keywords, once plain and once per state, breakpoint (and state with it when stacked) and container size. */
/** A name as 0.1 wrote it in a class. */
const inClass = (s: string): string => s.replace(/[^A-Za-z0-9_-]/g, "-").toLowerCase();
function classesOf(old: Dict, o: Dict, fams: unknown, rows: readonly Row[], keywords: Set<string>): OldClass[] {
  const bps = Object.entries(isObj(old["breakpoints"]) ? (old["breakpoints"] as Dict) : DEFAULT_BREAKPOINTS).filter(([, w]) => w !== 0).map(([n]) => inClass(n));
  const sizes = isObj(old["containers"]) ? Object.entries(old["containers"] as Dict).flatMap(([c, d]) => (isObj(d) && isObj(d["sizes"]) ? Object.keys(d["sizes"] as Dict).map((z) => inClass(`cq-${c}-${z}`)) : [])) : [];
  const own = (name: string): Dict => (isObj(fams) && isObj((fams as Dict)[name]) ? ((fams as Dict)[name] as Dict) : {});
  const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const inc = strs(o["include"]);
  const exc = strs(o["exclude"]);
  const hit = (list: string[], n: string): boolean => list.some((p) => { const e = p.split(".").map((x) => x.toLowerCase()).join("-"); return n === e || n.startsWith(`${e}-`); });
  const out: OldClass[] = [];
  for (const r of rows) {
    const f = own(r.name);
    const fi = strs(f["include"]);
    const fe = strs(f["exclude"]);
    const word = (k: string): boolean => (fi.length === 0 || fi.includes(k)) && !fe.includes(k);
    let names: string[];
    if (r.words !== undefined) names = Object.keys(r.words).filter(word);
    else {
      const tokens = new Set((r.cat === "sizing" ? ["sizes", "spacing"] : [r.slot!]).flatMap((sl) => oldScaleNames(old, sl)));
      names = [...tokens].filter((n) => (inc.length === 0 || hit(inc, n)) && (fi.length === 0 || hit(fi, n)) && !hit(exc, n) && !hit(fe, n));
      // 0.1 printed a keyword only where no token it printed has the word
      if (o["keywords"] === true) {
        const added = (OLD_WORDS[r.name] ?? []).filter((w) => word(w) && !names.includes(w));
        added.forEach((w) => keywords.add(`${r.name}-${w}`));
        names = [...new Set([...names, ...added])];
      }
    }
    const states = (Array.isArray(f["states"]) ? strs(f["states"]) : strs(o["states"])).map((s) => s.replace(/[^A-Za-z0-9-]/g, "-"));
    const on = (key: string): boolean => (f[key] !== undefined ? f[key] === true || (Array.isArray(f[key]) && (f[key] as unknown[]).length > 0) : o[key] === true || (Array.isArray(o[key]) && (o[key] as unknown[]).includes(r.name)));
    const b = on("breakpoints") ? bps : [];
    const prefixes = ["", ...states, ...b, ...(o["stack"] === true ? b.flatMap((bp) => states.map((st) => `${bp}-${st}`)) : []), ...(on("containers") ? sizes : [])];
    for (const p of prefixes) for (const n of names) out.push({ prefix: p === "" ? "" : `${p}-`, base: `${r.name}-${n}` });
  }
  return out;
}
/** Writes the 0.2 `utilities` block, claiming 0.1's. Called by the components pass, which owns the alias book (an alias is declared once in the theme). */
export function migrateUtilities(ctx: Ctx, book: AliasBook): void {
  const u = ctx.old["utilities"];
  if (!isObj(u)) return;
  const modes = modeValues(ctx.old);
  // a theme with no breakpoints has 0.1's defaults
  ctx.utilityNames.breakpoints.push(...Object.keys(isObj(ctx.old["breakpoints"]) ? ctx.old["breakpoints"] : DEFAULT_BREAKPOINTS));
  if (isObj(ctx.old["containers"]))
    for (const [c, d] of Object.entries(ctx.old["containers"])) ctx.utilityNames.containers[c] = isObj(d) && isObj(d["sizes"]) ? Object.keys(d["sizes"]) : [];
  const item = (cat: string | undefined, what: string, fix: string, entries: string[] = [], kind: "utility" | "dropped" = "utility"): void =>
    ctx.item({ kind, path: cat === undefined ? "utilities" : `utilities.${cat}`, from: cat === undefined ? ["utilities"] : ["utilities", cat], what, fix, entries });

  /** One 0.1 state name → what it is in 0.2. */
  const stateOf = (s: string): StateName => {
    if (s.startsWith("peer-")) return { cut: `${s} (peer variants are not in 0.2: a state of an earlier sibling has no class)` };
    if (s === "motion-safe") return { cut: "motion-safe (cut: write the base and a reduced-motion override)" };
    const group = s.startsWith("group-");
    const bare = group ? s.slice(6) : s;
    if (bare.startsWith("peer-")) return { cut: `${s} (peer variants are not in 0.2)` };
    if (bare === "print" || bare === "rtl" || bare === "ltr" || bare === "motion-reduce") {
      if (group) return { cut: `${s} (a group form never reads an environment)` };
      return { to: "env", name: bare === "motion-reduce" ? "reduced-motion" : bare };
    }
    const wrap = (n: string): string => (group ? `group-${n}` : n);
    const c = stateCondition(bare);
    if (c !== undefined && c["state"] !== undefined) return { to: "states", name: wrap(c["state"] as string) };
    if (c !== undefined && (c["aria"] !== undefined || c["data"] !== undefined)) {
      const placed = book.place(bare, c);
      if (typeof placed["state"] === "string") return { to: "states", name: wrap(placed["state"]) };
      const a = placed["aria"];
      const held = typeof a === "string" ? ARIA_ATTRIBUTE_STATE[a] : undefined;
      if (held !== undefined) return { to: "states", name: wrap(held) };
    }
    if (c === undefined || c["env"] !== undefined) {
      if (group) return { cut: `${s} (not a state)` };
      // `tone.danger` is a value of the general mode tone; a bare value is a registry mode value
      if (!group && bare.includes(".") && /^[A-Za-z][\w-]*\.[A-Za-z][\w-]*$/.test(bare)) return { to: "modes", name: bare.replace(".", "=") };
      const owners = modes.get(bare);
      if (!group && owners !== undefined) return { to: "modes", name: owners.length > 1 ? `${owners[0]}=${bare}` : bare };
      if (!group && (bare === "light" || bare === "dark")) return { cut: `${s} (the theme has no theme mode ${bare}: add it to modes and to the family's modes)` };
    }
    return { cut: `${s} (neither a state, an environment nor a mode value 0.2 knows)` };
  };

  interface Fam {
    props: string[];
    states: Set<string>;
    env: Set<string>;
    modes: Set<string>;
    at: boolean;
    containers: boolean;
    /** The tokens each row narrows to, by the slot of the scale the row reads: one entry per 0.1 family (`include` undefined: every token). 0.2 narrows the whole family, so the superset is written (finding 8). */
    narrow: Map<string, { row: string; include: string[] | undefined }[]>;
    excludes: { row: string; exclude: string[] }[];
    /** Each 0.1 family's own breakpoint and container flags: 0.2 has one `at` and one `containers` for the family, so the superset is written. */
    flags: { row: string; at: boolean; containers: boolean }[];
    from: string[];
    options: string;
  }
  const out = new Map<string, Fam>();
  /** The slots of the scales a 0.2 family reads: a family with several keys its token list by them (utilities/11). */
  const slotsOf = (fam: string): string[] => fam === "sizing" ? ["sizes", "spacing"] : [...new Set(ROWS.filter((r) => r.fam === fam && r.slot !== undefined).map((r) => r.slot!))];
  const stateCats: string[] = [];
  const bpCats: string[] = [];
  const stackCats: string[] = [];
  const naming = new Map<string, string[]>();
  /** A cut state, once for the theme: the categories that named it. */
  const cutStates = new Map<string, { st: string; cats: string[] }>();
  const stateRenames = new Set<string>();
  /** The 0.1 families some category selected, and the slots of the scales they read. */
  const pickedRows = new Set<string>();
  const pickedSlots = new Set<string>();
  const prefixes = new Set<string>();
  // the top names of a scale an include can name: a scale written as { base, variants } has base and its variants
  const topNames = (slot: string): string[] => oldScaleNames(ctx.old, slot, false).map((n) => n.split("-")[0]!);
  const spacingTokens = topNames("spacing");
  const sizesTokens = topNames("sizes");

  const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

  for (const cat of Object.keys(u)) {
    const raw = u[cat];
    if (!CATEGORIES.includes(cat)) {
      item(cat, `the 0.1 utilities category ${cat} is not one 0.1 builds`, "remove it: 0.2's utilities has families spacing, colors, radii, typography, borders, shadows, filters, opacity, motion, sizing, layout and interaction", [JSON.stringify(raw)]);
      ctx.claim(["utilities", cat]);
      continue;
    }
    if (raw === false || raw === undefined) {
      ctx.claim(["utilities", cat]);
      continue;
    }
    const o: Dict = isObj(raw) ? raw : {};
    if (raw !== true && !isObj(raw)) {
      item(cat, `the 0.1 utilities category ${cat} is neither true nor an object of options`, "write it by hand in 0.2's form", [JSON.stringify(raw)]);
      continue;
    }
    ctx.claim(["utilities", cat]);
    // 0.1 made the keyword families only with `keywords: true`, except in a category that has no other (layout, interaction)
    const keywordsOn = o["keywords"] === true || !ROWS.some((r) => r.cat === cat && r.words === undefined);
    const rows = ROWS.filter((r) => r.cat === cat && (keywordsOn || r.words === undefined));
    // the families: all, a list, or a map (`false` leaves one out, `true` takes it, an object narrows it)
    const fams = o["families"];
    const selected = new Map<string, Dict>();
    const unknown: string[] = [];
    if (Array.isArray(fams)) {
      for (const f of fams) {
        if (typeof f === "string" && rows.some((r) => r.name === f)) selected.set(f, {});
        else unknown.push(String(f));
      }
    } else if (isObj(fams)) {
      for (const [f, v] of Object.entries(fams)) {
        if (!rows.some((r) => r.name === f)) unknown.push(f);
        else if (v === true) selected.set(f, {});
        else if (isObj(v)) selected.set(f, v);
      }
    } else for (const r of rows) selected.set(r.name, {});
    if (unknown.length > 0) item(cat, `${unknown.join(", ")} ${unknown.length === 1 ? "is" : "are"} no family of ${cat} (0.1 fails the build for it)`, "remove it", unknown);
    const picked = rows.filter((r) => selected.has(r.name));
    const flags: string[] = [];

    const keywords = new Set<string>();
    for (const c of classesOf(ctx.old, o, fams, picked, keywords)) {
      const name = `${c.prefix}${c.base}`;
      if (!(name in ctx.utilityNames.bases)) ctx.utilityNames.old.push(name);
      ctx.utilityNames.bases[name] = c.base;
    }
    ctx.utilityNames.classes = ctx.utilityNames.old.length;
    for (const k of keywords) ctx.utilityNames.keywords[k] = true;
    for (const r of picked) {
      pickedRows.add(r.name);
      if (r.slot !== undefined) for (const sl of r.fam === "sizing" ? ["sizes", "spacing"] : [r.slot]) pickedSlots.add(sl);
    }

    // the options: states, breakpoints, containers, stack
    const statesRaw = strings(o["states"]);
    const sorted = { states: new Set<string>(), env: new Set<string>(), modes: new Set<string>() };
    const names: string[] = [];
    // a family's own states are told to `keep` too: its classes carry them
    if (isObj(fams)) for (const v of Object.values(fams)) if (isObj(v)) for (const st of statesOf(v["states"])) ctx.utilityNames.states[st] ??= stateOf(st);
    for (const st of statesRaw) {
      const r = stateOf(st);
      ctx.utilityNames.states[st] = r;
      if ("cut" in r) {
        const have = cutStates.get(st) ?? { st: r.cut, cats: [] };
        have.cats.push(cat);
        cutStates.set(st, have);
        continue;
      }
      sorted[r.to].add(r.name);
      prefixes.add(r.to === "states" ? (r.name.startsWith("group-") ? "group" : "state") : r.to);
      if (r.to === "states" && !r.name.startsWith("group-") && !stateCats.includes(cat)) stateCats.push(cat);
      if (st !== r.name) names.push(`${st} → ${r.name}`);
    }
    if (isObj(fams))
      for (const [f, v] of Object.entries(fams))
        if (isObj(v) && Array.isArray(v["states"]) && JSON.stringify(v["states"]) !== JSON.stringify(o["states"] ?? []))
          flags.push(`${f} lists its own states (${strings(v["states"]).join(", ")}): 0.2 lists states for the family, so every ${cat} property gets the category's states`);
    const bp = o["breakpoints"];
    const cq = o["containers"];
    /** Whether 0.1 made breakpoint (or container) classes for a family: its own flag, else the category's (a list names the families). */
    const rowOn = (r: Row, key: "breakpoints" | "containers"): boolean => {
      const own = isObj(fams) && isObj(fams[r.name]) ? (fams[r.name] as Dict)[key] : undefined;
      if (own !== undefined) return own === true;
      const c = key === "breakpoints" ? bp : cq;
      return Array.isArray(c) ? c.includes(r.name) : c === true;
    };
    const anyBp = picked.some((r) => rowOn(r, "breakpoints"));
    const anyCq = picked.some((r) => rowOn(r, "containers"));
    if (anyBp && !bpCats.includes(cat)) bpCats.push(cat);
    if (anyBp) prefixes.add("breakpoint");
    if (anyCq) prefixes.add("container");
    if (o["stack"] === true) stackCats.push(cat);

    // narrowing
    const include = strings(o["include"]);
    const exclude = strings(o["exclude"]);
    const famInclude = new Map<string, string[]>();
    const famExclude = new Map<string, string[]>();
    for (const [f, v] of selected) {
      if (strings(v["include"]).length > 0) famInclude.set(f, strings(v["include"]));
      if (strings(v["exclude"]).length > 0) famExclude.set(f, strings(v["exclude"]));
    }
    const keywordNarrow = [...famInclude.keys(), ...famExclude.keys()].filter((f) => rows.find((r) => r.name === f)?.words !== undefined);
    if (keywordNarrow.length > 0) flags.push(`${[...new Set(keywordNarrow)].join(", ")} narrow keyword classes: 0.2 makes a keyword family whole, so the narrowing is not written (leave the property out of include.properties, or write the classes you need in a part)`);

    // the 0.2 families
    for (const fam of FAMILY_ORDER) {
      const mine = picked.filter((r) => r.fam === fam);
      if (mine.length === 0) continue;
      const e: Fam = out.get(fam) ?? { props: [], states: new Set(), env: new Set(), modes: new Set(), at: false, containers: false, narrow: new Map(), excludes: [], flags: [], from: [], options: "" };
      for (const r of mine) if (!e.props.includes(r.prop)) e.props.push(r.prop);
      for (const st of sorted.states) e.states.add(st);
      for (const v of sorted.env) e.env.add(v);
      for (const v of sorted.modes) e.modes.add(v);
      for (const r of mine) {
        const at = rowOn(r, "breakpoints");
        const cn = rowOn(r, "containers");
        if (at) e.at = true;
        if (cn) e.containers = true;
        e.flags.push({ row: r.name, at, containers: cn });
      }
      // a row's tokens: the category's list narrowed by its own (0.1 asked for both), under the slot of the scale the row reads (a family with one scale has the one list)
      for (const r of mine) {
        if (r.words !== undefined) continue;
        const own = famInclude.get(r.name);
        const inc = include.length > 0 && own !== undefined ? narrower(own, include) : own ?? (include.length > 0 ? include : undefined);
        const slotKeys = r.fam === "sizing" ? ["sizes", "spacing"] : [r.slot!];
        for (const k of slotKeys) {
          const mine2 = inc === undefined ? undefined : r.fam === "sizing" ? inc.filter((t) => (k === "sizes" ? sizesTokens : spacingTokens).includes(t.split(".")[0]!.toLowerCase())) : inc;
          e.narrow.set(k, [...(e.narrow.get(k) ?? []), { row: r.name, include: mine2 }]);
        }
        if (inc !== undefined && r.fam === "sizing")
          for (const t of inc) if (![...sizesTokens, ...spacingTokens].includes(t.split(".")[0]!.toLowerCase())) flags.push(`${r.name} include names ${t}, a token of neither the sizes nor the spacing scale: it narrows nothing in 0.2`);
        e.excludes.push({ row: r.name, exclude: [...exclude, ...(famExclude.get(r.name) ?? [])] });
      }
      e.from.push(cat);
      const opts = JSON.stringify([[...sorted.states], [...sorted.env], [...sorted.modes], anyBp, anyCq]);
      if (e.options !== "" && e.options !== opts) flags.push(`${fam} also gets classes from 0.1's ${e.from.filter((c) => c !== cat).join(", ")}, with other states, breakpoints or containers: 0.2 lists them for the family, so the union is written`);
      e.options = opts;
      out.set(fam, e);
    }
    // font is one short for the weight and the family
    if (picked.some((r) => r.name === "font-weight") !== picked.some((r) => r.name === "font-family") && picked.some((r) => r.prop === "font"))
      flags.push("font-weight and font-family are both the short font in 0.2: the one written makes the classes of both");

    // the class names of a family are told once, below; what is different from the rule is the category's
    const told: string[] = naming.get(cat) ?? [];
    for (const r of picked) {
      if (r.words !== undefined) told.push(...new Set(Object.entries(r.words).filter(([, c]) => !(r.gone ?? []).includes(c)).map(([k, c]) => `${r.name}-${k} → ${c}`)));
      else told.push(`${r.name}-<token> → ${r.stem}-<token>`);
    }
    naming.set(cat, [...new Set(told)]);
    const lost = picked.flatMap((r) => (r.gone ?? []).map((c) => `${OLD}${(r.words !== undefined ? r.name : r.name)}-${r.words !== undefined ? Object.keys(r.words).find((k) => r.words![k] === c)! : c.slice((r.stem ?? "").length + 1)} → (no class: 0.2's ${r.prop} has no ${c})`));
    if (lost.length > 0) item(cat, `${cat}: classes 0.1 made that 0.2 does not`, "use a part with the css for them, or the nearest keyword", lost, "dropped");
    const changed = picked.filter((r) => r.note !== undefined).map((r) => r.note!);
    if (changed.length > 0) item(cat, `${cat}: a class is kept and prints otherwise than 0.1's`, "check what the page needs", changed);
    // 0.1 made `auto`, `full`, `none` ... only with keywords: true; 0.2 makes a family's keywords with it
    if (o["keywords"] !== true && ["spacing", "sizing", "motion"].includes(cat) && picked.length > 0)
      flags.push("0.1 made the keyword classes (m-auto, w-full, transition-none, ...) only with keywords: true: 0.2 makes them with the family");
    if (flags.length > 0) item(cat, `${cat}: 0.2 cannot say some of what 0.1's options said`, "check the written family, and narrow it by hand (include.properties, include.tokens, exclude) if the extra classes matter", flags);
    for (const n of names) stateRenames.add(n);
    if (sorted.modes.size > 0 || sorted.env.size > 0) void 0;
  }

  // the written families
  const block: Dict = {};
  for (const fam of FAMILY_ORDER) {
    const e = out.get(fam);
    if (e === undefined) continue;
    const spec: Dict = {};
    if (e.states.size > 0) spec["states"] = [...e.states];
    if (e.env.size > 0) spec["env"] = [...e.env];
    if (e.at) spec["at"] = true;
    if (e.containers) spec["containers"] = true;
    if (e.modes.size > 0) spec["modes"] = [...e.modes];
    const inc: Dict = {};
    /** Every token of a slot, by its full path: a keyed list leaves out the tokens of a slot it does not name. */
    const domainOf = (slot: string): string => (slot === "colors" ? "colors" : [Object.entries(ctx.old).find(([k, v]) => k !== "utilities" && isObj(v) && slot in v)?.[0], slot].filter(Boolean).join("."));
    const whole = WHOLE.has(fam) && ROWS.filter((r) => r.fam === fam).every((r) => e.props.includes(r.prop));
    if (!whole) inc["properties"] = e.props;
    // a family of one scale takes its tokens as a list, a family of several keys them by scale (utilities/11)
    // the superset of what 0.1 made (finding 8): a slot is narrowed only when every 0.1 family of it was, to the union; what 0.2 makes beyond a 0.1 family's own list is told once
    const tokensOut = new Map<string, string[]>();
    const extra: string[] = [];
    for (const [slot, rows] of e.narrow) {
      const all = rows.every((x) => x.include !== undefined);
      const union = [...new Set(rows.flatMap((x) => x.include ?? []))];
      if (all && union.length > 0) tokensOut.set(slot, union);
      for (const x of rows) {
        if (x.include === undefined || (all && x.include.length === union.length)) continue;
        extra.push(`${x.row}: 0.1 made only ${x.include.join(", ")}; 0.2 also makes ${all ? union.filter((t) => !x.include!.includes(t)).join(", ") : "every other token of the scale"}`);
      }
    }
    if (tokensOut.size > 0) inc["tokens"] = slotsOf(fam).length > 1 ? Object.fromEntries([...[...e.narrow].filter(([, rows]) => rows.some((x) => x.include === undefined)).map(([slot]): [string, string[]] => [slot, [domainOf(slot)]]), ...tokensOut]) : [...new Set([...tokensOut.values()].flat())];
    if (Object.keys(inc).length > 0) spec["include"] = inc;
    const exs = e.excludes.map((x) => x.exclude);
    const exOut = exs.length === 0 ? [] : exs[0]!.filter((t) => exs.every((l) => l.includes(t)));
    if (exOut.length > 0) spec["exclude"] = exOut;
    for (const x of e.excludes) {
      const gone = x.exclude.filter((t) => !exOut.includes(t));
      if (gone.length > 0) extra.push(`${x.row}: 0.1 left out ${gone.join(", ")}; 0.2 excludes for the whole ${fam} family, so those classes are made`);
    }
    for (const [key, word] of [["at", "breakpoint"], ["containers", "container"]] as const)
      if (key === "at" ? e.at : e.containers) for (const x of e.flags) if (!(key === "at" ? x.at : x.containers)) extra.push(`${x.row}: 0.1 made no ${word} classes for it; 0.2's ${key} is for the whole ${fam} family, so it makes them`);
    if (extra.length > 0) item(undefined, `${fam}: 0.2 makes classes beyond what 0.1's narrowing allowed (one include and exclude for the whole family, written as the superset)`, "narrow the family by hand (include.tokens, exclude) if the extra classes matter", extra);
    block[fam] = Object.keys(spec).length === 0 ? true : spec;
  }
  if (Object.keys(block).length === 0) {
    // every category was empty or left out: nothing to write (0.2 rejects an empty block)
    ctx.claim(["utilities"]);
    return;
  }
  // keys 0.1 never had stay where the config puts them (`keep`)
  ctx.set(["utilities"], block, ["utilities"]);
  ctx.claim(["utilities"]);
  ctx.rewrite("utilities", Object.keys(block).length);

  // the naming rule, once: every family's class is <prefix>-<short>-<value> (ADR 0007 decision 4), and what differs from it is the category's item above
  if (pickedSlots.has("colors")) {
    const own = (n: unknown): boolean => isObj(n) && Object.entries(n).some(([k, v]) => ["ladder", "steps", "light", "lighter", "dark", "darker", "tones"].includes(k) || own(v));
    if (own(ctx.old["colors"])) ctx.utilityNames.exact = false;
  }
  const camel = [...pickedSlots].flatMap((sl) => camelTokens(ctx.old, sl).map((c) => `${c.token}: ${c.was} in 0.1's class names → ${c.now} in 0.2's`));
  const rule: string[] = [...camel.map((c) => `token ${c}`)];
  rule.push(...[...naming].map(([c, l]) => `${c}: ${l.join(", ")} (each as ${OLD}<name> → ${NEW}<new name>)`));
  const PREFIX: Record<string, string> = {
    breakpoint: `${OLD}<breakpoint>-<family>-<token> → ${NEW}<breakpoint>:<short>-<token>`,
    container: `${OLD}cq-<container>-<size>-<family>-<token> → ${NEW}@<container>/<size>:<short>-<token>`,
    state: `${OLD}<state>-<family>-<token> → ${NEW}<state>:<short>-<token>`,
    group: `${OLD}group-<state>-<family>-<token> → ${NEW}group-<state>:<short>-<token>`,
    env: `${OLD}<environment>-<family>-<token> → ${NEW}<environment>:<short>-<token>`,
    modes: `${OLD}<mode value>-<family>-<token> → ${NEW}<mode value>:<short>-<token>`,
  };
  for (const k of prefixes) if (PREFIX[k] !== undefined) rule.push(PREFIX[k]!);
  item(
    undefined,
    "the utility classes are named another way in 0.2: <prefix>-<short>-<value> (<prefix>-p-md for <was>-utilities-padding-md), with no utilities- in the name, the condition prefixes in front joined by \":\" (md:hover:p-md), a token at the root of its scale with no value part (rounded-base is rounded; the base spacing value has no class: no p, m or gap), a keyword with the name the catalogue gives it (hidden, flex-row, w-full), and a token that is not in the property's own scale by its full path (w-layout-spacing-md for a spacing token, where the sizes scale has none of that name)",
    "change the class names in the markup and the styles: the catalogue's names are the ones to write; `keep` is already rewritten",
    [...new Set(rule)].sort(),
  );
  for (const [st, c] of cutStates) item(undefined, `the state ${c.st} is cut`, "write the base and the state's own rule in a part instead", c.cats.map((x) => `${x}: ${OLD}${st}-<family>-<value>`), "dropped");
  const matches: string[] = [];
  const states = new Set([...out.values()].flatMap((f) => [...f.states]));
  if (states.has("hover")) matches.push("hover: holds only on a device that hovers");
  if (states.has("disabled")) matches.push("disabled: matches aria-disabled too");
  if ([...states].some((x) => x.startsWith("group-"))) matches.push('group-: the marked element is <element data-<prefix>-group>, not class="<was>-group": change the markup');
  if ([...out.values()].some((f) => f.modes.size > 0)) matches.push("a mode prefix reads the attribute data-<prefix>-<mode> (data-<prefix>-theme for light and dark), not data-<mode>");
  if (matches.length > 0) item(undefined, "a prefix of a utility class matches differently in 0.2", "change the markup that sets the attribute or the class, and check the states you rely on", matches);
  if (stateRenames.size > 0) item(undefined, "states are written as 0.2 names them", "none: the classes carry these prefixes", [...stateRenames].sort().map((n) => `state ${n}`), "utility");
  if (stackCats.length > 0)
    item(undefined, `stack: true (${stackCats.join(", ")}) made every breakpoint and state together as a class of its own (md-hover-background-accent); 0.2 has no such setting: a class with two prefixes (md:hover:bg-accent) prints when the build's content scan finds it or utilities.keep names it`, "name the stacked classes you use in utilities.keep, or let the content scan find them", stackCats.map((c) => `${c}: stack: true`));
  const both = stateCats.filter((c) => bpCats.includes(c));
  if (both.length > 0)
    item(undefined, `${both.join(", ")} put a state (hover:) and a breakpoint (md:) on the one category: they now sort the other way round: 0.1 printed breakpoints after states, so md: beat hover:; 0.2 prints state before breakpoint, so hover: beats md:`, "check a class that sets one property under both; write the rule that should win in a part if it matters", both.map((c) => `${c}: states and breakpoints`));
}

const kebabOf = (s: string): string => s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
const LEAFLESS = new Set(["modes", "unit", "steps", "ladder", "ref", "value", "tones", "when", "curve", "variants", "type", "format"]);

export type KeepResult = { to: string } | { why: string };

/** A token of the written theme in one slot: 0.2's word for it, its path as written (`["typography", "fontSize", "muted"]`), and its value. */
interface Token {
  now: string;
  path: string[];
  value: unknown;
}
/** The tokens of a slot of the written theme by 0.1's class word (the token's segments lower-cased, joined by "-"; `base` for the scale's own value). A palette's generated tones are not in the written theme, so their classes are not words. */
function scaleTokens(raw: Dict, slot: string): Map<string, Token> {
  const words = new Map<string, Token>();
  const domain = slot === "colors" ? "colors" : Object.entries(raw).find(([k, v]) => k !== "utilities" && isObj(v) && slot in v)?.[0];
  if (domain === undefined) return words;
  const node = slot === "colors" ? raw["colors"] : (raw[domain] as Dict)[slot];
  if (node === undefined) return words;
  const root = slot === "colors" ? ["colors"] : [domain, slot];
  const walk = (n: unknown, path: string[]): void => {
    const was = path.map((x) => x.toLowerCase()).join("-");
    const at = (v: unknown): Token => ({ now: path.map(kebabOf).join("-"), path: [...root, ...path], value: v });
    if (path.length > 0) words.set(was, at(n));
    if (!isObj(n)) return;
    for (const [k, v] of Object.entries(n)) {
      if (LEAFLESS.has(k) || k.startsWith("$")) continue;
      if (k === "base") words.set(path.length === 0 ? "base" : was, path.length === 0 ? { now: "base", path: root, value: v } : at(v));
      else walk(v, [...path, k]);
    }
  };
  walk(node, []);
  if (!isObj(node)) words.set("base", { now: "base", path: root, value: node });
  return words;
}

const slotsOfRow = (r: Row): string[] => (r.cat === "sizing" ? ["sizes", "spacing"] : [r.slot!]);
/** Whether a token list of the written block (`include.tokens`, `exclude`) covers a token: a name inside the family's domain (`ink`), or a full path (`typography.fontSize.muted`). */
function covers(list: readonly string[], word: string, t: Token): boolean {
  const low = (s: string): string => s.split(".").map((x) => x.toLowerCase()).join("-");
  const full = low(t.path.join("."));
  return list.some((e) => { const x = low(e); return word === x || word.startsWith(`${x}-`) || full === x || full.startsWith(`${x}-`); });
}
/** The token list of a family for one slot, when the block narrows it. */
function included(spec: Dict, slot: string): string[] | undefined {
  const inc = isObj(spec["include"]) ? (spec["include"] as Dict)["tokens"] : undefined;
  const l = Array.isArray(inc) ? inc : isObj(inc) ? (inc as Dict)[slot] : undefined;
  return Array.isArray(l) ? (l as string[]) : undefined;
}
/** The class of the scale's own value: the stem, except where another property owns it. */
const rootClass = (r: Row): string => (r.name === "font-family" ? "font-family" : r.stem!);
/** The scale's own value in the spacing family makes no class. */
const noRoot = (r: Row, word: string): boolean => r.fam === "spacing" && word === "base";

/**
 * Two classes the written block would print under one name (the colour `muted` and the font size `muted` are both `text-muted`), or a token named like a keyword: the later token leaves its family (`exclude`),
 * the colour before the font size or the width, the weight before the font family, and a keyword before a token. Changes `raw.utilities`, records why in `names.excluded`, and returns every class name the families make.
 */
/** The properties of a keyword family whose class something of the parent holds: the family's other properties, which the child lists instead. */
export function keywordClash(raw: Dict, held: ReadonlySet<string>): { fam: string; prop: string; cls: string; keep: string[] }[] {
  const block = isObj(raw["utilities"]) ? (raw["utilities"] as Dict) : {};
  const out: { fam: string; prop: string; cls: string; keep: string[] }[] = [];
  for (const [fam, spec] of Object.entries(block)) {
    const listed = isObj(spec) && isObj(spec["include"]) ? (spec["include"] as Dict)["properties"] : undefined;
    let props = Array.isArray(listed) ? (listed as string[]) : [...new Set(ROWS.filter((r) => r.fam === fam).map((r) => r.prop))];
    for (const r of ROWS.filter((x) => x.fam === fam && x.words !== undefined && props.includes(x.prop))) {
      const cls = Object.values(r.words!).find((c) => held.has(c) && !(r.gone ?? []).includes(c));
      if (cls === undefined || !props.includes(r.prop)) continue;
      props = props.filter((p) => p !== r.prop);
      out.push({ fam, prop: r.prop, cls, keep: props });
    }
  }
  // each family's last list is its list
  return out.map((x) => ({ ...x, keep: out.filter((y) => y.fam === x.fam).at(-1)!.keep }));
}

export function settleNames(raw: Dict, names: UtilityNames, parent: ReadonlySet<string> = new Set()): Set<string> {
  const block = isObj(raw["utilities"]) ? (raw["utilities"] as Dict) : {};
  const written = (r: Row): boolean => {
    const spec = block[r.fam];
    const props = isObj(spec) && isObj(spec["include"]) ? (spec["include"] as Dict)["properties"] : undefined;
    return spec !== undefined && spec !== null && (!Array.isArray(props) || props.includes(r.prop));
  };
  const rows = ROWS.filter(written);
  /** A class name and who has it: a keyword (`""`), or a token by its full path. */
  const held = new Map<string, string>();
  for (const r of rows) {
    if (r.words !== undefined) for (const c of Object.values(r.words)) if (!(r.gone ?? []).includes(c)) held.set(c, "");
    for (const k of NEW_WORDS[r.name] ?? []) held.set(`${r.stem}-${k}`, "");
  }
  // a child cannot rename what its parent holds: the token leaves its family instead
  for (const c of parent) if (!held.has(c)) held.set(c, "^");
  for (const r of rows) {
    if (r.stem === undefined) continue;
    const slots = slotsOfRow(r);
    for (const slot of slots) {
      // a token outside the property's own scale is named by its full path, which nothing else has
      if (slot !== slots[0]) continue;
      for (const [word, t] of scaleTokens(raw, slot)) {
        const spec: Dict = isObj(block[r.fam]) ? (block[r.fam] as Dict) : {};
        const only = included(spec, slot);
        const ex = Array.isArray(spec["exclude"]) ? (spec["exclude"] as string[]) : [];
        if (noRoot(r, word) || (only !== undefined && !covers(only, word, t)) || covers(ex, word, t)) continue;
        const cls = word === "base" ? rootClass(r) : `${r.stem}-${t.now}`;
        const path = t.path.join(".");
        const has = held.get(cls);
        if (has === undefined || has === path) {
          held.set(cls, path);
          continue;
        }
        block[r.fam] = { ...spec, exclude: [...ex, path] };
        names.excluded[`${slot}:${word}`] =
          has === "^"
            ? `the parent has a component, a part or a mixin with the class ${cls}, so the token is left out of utilities.${r.fam} (rename it in the parent to have the class)`
            : has === ""
              ? "0.2 has a keyword class of the same name, so the token is left out of the family (rename the token to have its class)"
            : `two tokens would print one class name: the ${has.split(".").slice(0, -1).join(".")} token keeps it, and the ${slot} one is left out of utilities.${r.fam} (rename one token to have both)`;
      }
    }
  }
  return new Set([...held].filter(([, v]) => v !== "^").map(([k]) => k));
}

const TONE = /(^|-)(light|lighter|dark|darker)$/;

/**
 * A 0.1 class name (`<prefix>-utilities-md-hover-padding-sm`) as 0.2 names it (`md:hover:p-sm`), or why it has no 0.2 class (`why`, one wording for every class with the same reason). `was` is the 0.1 class prefix. A name is rewritten
 * only when the written block can make it: the family is written with that property, its states, environments, modes, breakpoints and containers are listed, and the token is one the written theme has. `names` is what the utilities pass
 * learned (each 0.1 state's 0.2 name, the breakpoints and the containers, the tokens left out of a family); `raw` is the written theme.
 */
export function keepName(name: string, was: string, names: UtilityNames | undefined, raw: Dict): KeepResult {
  const lead = was === "" ? "" : `${was}-`;
  if (!name.startsWith(`${lead}utilities-`)) return { why: "not a class of 0.1's utilities (<prefix>-utilities-...)" };
  const block = isObj(raw["utilities"]) ? (raw["utilities"] as Dict) : {};
  const segs = name.slice(lead.length + "utilities-".length).split("-");
  const bps = names?.breakpoints ?? [];
  for (let i = 0; i < segs.length; i++) {
    const rest = segs.slice(i).join("-");
    const named = [...ROWS].filter((r) => rest === r.name || rest.startsWith(`${r.name}-`)).sort((x, y) => y.name.length - x.name.length);
    if (named.length === 0) continue;
    const longest = named[0]!.name.length;
    // the rows of one name (flex has five properties): the one whose keyword this is
    const same = named.filter((r) => r.name.length === longest);
    const wordOf = (r: Row): string => (rest === r.name ? "" : rest.slice(r.name.length + 1));
    const row = same.find((r) => r.words !== undefined && wordOf(r) in r.words) ?? same[0]!;
    const word = wordOf(row);
    const prefixes: string[] = [];
    let conds = segs.slice(0, i);
    const bp = bps.find((b) => inClass(b) === conds[0]);
    if (bp !== undefined) {
      prefixes.push(bp);
      conds = conds.slice(1);
    }
    let container: string | undefined;
    const cq = conds.indexOf("cq");
    if (cq >= 0) {
      const tail = conds.slice(cq + 1).join("-");
      for (const [c, sizes] of Object.entries(names?.containers ?? {})) for (const sz of sizes) if (tail === inClass(`${c}-${sz}`)) container = `@${c}/${sz}`;
      if (container === undefined) return { why: "the class names no container and size of the theme" };
      conds = conds.slice(0, cq);
    }
    const state = conds.join("-");
    // the condition first: a class under a cut state has no 0.2 class whatever its family and token
    let condition: { list: "states" | "env" | "modes"; name: string } | undefined;
    if (state !== "") {
      if (state.startsWith("peer-") || state.startsWith("group-peer-")) return { why: "peer variants are not in 0.2" };
      // a class name has no "." or "=": tone.danger is tone-danger, data-state=open is data-state-open
      const st = Object.entries(names?.states ?? {}).find(([k]) => k.replace(/[^A-Za-z0-9-]/g, "-") === state)?.[1];
      if (st === undefined) return { why: "its state is none the written block lists" };
      if ("cut" in st) return { why: st.cut };
      condition = { list: st.to, name: st.name };
    }
    // the family and the property
    const spec = block[row.fam];
    if (spec === undefined) return { why: `the ${row.fam} family is not written in utilities` };
    const sp: Dict = isObj(spec) ? spec : {};
    const props = isObj(sp["include"]) && Array.isArray((sp["include"] as Dict)["properties"]) ? ((sp["include"] as Dict)["properties"] as unknown[]) : undefined;
    if (props !== undefined && !props.includes(row.prop)) return { why: names?.excluded[`prop:${row.fam}:${row.prop}`] ?? `its property is not in the written ${row.fam} family's properties` };
    // the class
    let cls: string;
    const gone = "0.2 has no such class for the keyword";
    if (row.words !== undefined) {
      const hit = row.words[word];
      if (hit === undefined) return { why: "0.1 made no class of that name" };
      if ((row.gone ?? []).includes(hit)) return { why: gone };
      cls = hit;
    } else {
      const w = word === "" ? "base" : word;
      const slots = slotsOfRow(row);
      const ex = Array.isArray(sp["exclude"]) ? (sp["exclude"] as string[]) : [];
      const found = slots.map((sl) => [sl, scaleTokens(raw, sl).get(w)] as const).filter((x): x is readonly [string, Token] => x[1] !== undefined);
      const hit = found.find(([sl, t]) => {
        const only = included(sp, sl);
        return (only === undefined || covers(only, w, t)) && !covers(ex, w, t);
      });
      // the keyword only where 0.1 printed the keyword: a token's class keeps the token's value, or has none
      if (names?.keywords[`${row.name}-${w}`] === true) {
        if ((row.gone ?? []).includes(`${row.stem}-${w}`)) return { why: gone };
        cls = `${row.stem}-${w}`;
      } else if (hit === undefined) {
          const out = found.map(([sl]) => names?.excluded[`${sl}:${w}`]).find((x) => x !== undefined);
          if (out !== undefined) return { why: out };
          if (slots[0] === "colors" && TONE.test(w)) return { why: "the generated tones (light, lighter, dark, darker) are not written in 0.2 (--keep-tones writes them)" };
          return { why: found.length === 0 ? "the written theme has no such token" : "the include and exclude of the written family leave the token out" };
      } else {
        const [slot, t] = hit;
        if (noRoot(row, w)) return { why: "the base spacing value has no class (no p, m or gap): write a step (p-md) in the markup, or apply the bare word on a part" };
        // a scale outside the family's own domain (the spacing token of a width) is named by its full path (ADR 0007 decision 4, value rule 3)
        cls = slot !== slots[0] ? [row.stem, ...t.path.map(kebabOf)].join("-") : w === "base" ? rootClass(row) : `${row.stem}-${t.now}`;
      }
    }
    // the conditions: each is listed on the family
    if (prefixes.length > 0 && sp["at"] !== true) return { why: `${row.fam} has no breakpoint classes (at is not written)` };
    if (container !== undefined) {
      if (sp["containers"] !== true) return { why: `${row.fam} has no container classes (containers is not written)` };
      prefixes.push(container);
    }
    if (condition !== undefined) {
      const listed = sp[condition.list];
      if (!Array.isArray(listed) || !listed.includes(condition.name)) return { why: `${row.fam} does not list ${condition.name}` };
      // a mode value prints bare when nothing else has its name
      const shown = condition.list === "states" ? kebabOf(condition.name) : condition.name.slice(condition.name.indexOf("=") + 1);
      prefixes.splice(prefixes.length > 0 && bps.includes(prefixes[0]!) ? 1 : 0, 0, shown);
    }
    return { to: [...prefixes, cls].join(":") };
  }
  return { why: "no family of 0.1's utilities has this name" };
}

/** Whether 0.2 binds a value of the theme mode to the operating system's setting: not the mode's default, which is the first value written. */
function bound(raw: Dict, value: string): boolean {
  const theme = isObj(raw["modes"]) ? (raw["modes"] as Dict)["theme"] : undefined;
  return value !== (Array.isArray(theme) ? theme[0] : "light");
}

/** Reads every class 0.1 made against the written theme: how many have a 0.2 class, and one item for each reason the others have none, naming them all. */
/** Class names, those with the same prefixes on one line, so a long list stays readable and complete. */
function braces(list: readonly string[], bases: Record<string, string>): string[] {
  const prefixes = new Map<string, string[]>();
  for (const n of list) {
    const base = bases[n]!;
    prefixes.set(base, [...(prefixes.get(base) ?? []), n.slice(0, n.length - base.length)]);
  }
  const lines = new Map<string, string[]>();
  for (const [base, p] of prefixes) lines.set(p.join(","), [...(lines.get(p.join(",")) ?? []), base]);
  const group = (l: string[]): string => (l.length === 1 ? l[0]! : `{${l.join(",")}}`);
  return [...lines].map(([p, b]) => `${OLD}${group(p.split(","))}${group(b)}`);
}

export function tellClasses(raw: Dict, names: UtilityNames, add: (i: { kind: "dropped" | "utility"; path: string; from: string[]; what: string; fix: string; entries: string[] }) => void): void {
  if (!isObj(raw["utilities"])) return;
  for (const n of names.old) {
    const k = keepName(`utilities-${n}`, "", names, raw);
    if ("to" in k) names.mapped++;
    else (names.lost[k.why] ??= []).push(n);
  }
  // 0.1 applied a light: or dark: class with no attribute while the operating system asked for it; 0.2 does so only for the value the theme mode binds, which is not its default
  for (const v of ["light", "dark"]) {
    const st = names.states[v] ?? names.states[`theme.${v}`];
    if (st === undefined || "cut" in st || st.to !== "modes" || bound(raw, v)) continue;
    const prefix = new RegExp(`(^|-)${v}-`);
    const hit = names.old.filter((n) => prefix.test(n.slice(0, n.length - names.bases[n]!.length)) && !Object.values(names.lost).some((l) => l.includes(n)));
    if (hit.length > 0) add({ kind: "utility", path: "utilities", from: ["utilities"], what: `${v}: classes apply only where data-<prefix>-theme="${v}" is set: 0.1 also applied them when the operating system prefers ${v} and no attribute was set`, fix: `set data-<prefix>-theme="${v}" where they must apply, or write the class without ${v}: for the ${v} look and the other prefix for the other`, entries: braces(hit, names.bases) });
  }
  for (const [why, lost] of Object.entries(names.lost)) {
    add({ kind: "dropped", path: "utilities", from: ["utilities"], what: `${lost.length} 0.1 utility ${lost.length === 1 ? "class has" : "classes have"} no 0.2 class: ${why}`, fix: "take the class out of the markup, or write what it did: another class, or css on a part", entries: braces(lost, names.bases) });
  }
}
