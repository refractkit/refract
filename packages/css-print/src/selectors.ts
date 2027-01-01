// The selector of a part rule (M1.T5.S5 part 1; ADR 0004 decisions 1, 4, 7; ADR 0010 decision 6): `.<part class>` and, when the condition has keys, one `:where(<compound>)`, so every part selector is (0,1,0). A pure
// function over the model's rule and context: nothing is written to a file here (the layers are T6). The rules this part does not print (`within`, and `mode`, which prints through variables, T5.S8) return `undefined`.
//
// The compound form is C20b's: a key with several alternatives (a state's members, an axis default's "absent or equal") is alone the `:where()` list, and next to other keys one `:is(…)` in the key's place; a one-member
// key stays bare. Keys in C10's order (data, aria, axis, state, env `:dir()`, has), then the negation (Q238).
import { attributeName, className, containerAnchorName, CORE_STATE_MEMBERS, kebab, modeAttributeName, boundPx } from "@refractkit/core/adapter";
import { assertTokenSelector, selectorItems, specificityOf } from "./specificity.js";
import { carriers, onRoot, rootOf } from "./sheet.js";
import type { Condition, Container, Context, Core, ModeInfo, Range, ReadForm, Rule, StateInfo, StateMember, StateSet, SurfaceSubjects, Subject, ThemeModel, Within } from "@refractkit/core/adapter";

/**
 * One selector of a printed rule and the at-rules it sits in, outermost first (`"@media (hover: hover)"`, `"@media (width >= 768px)"`, `"@container ex-panel (width >= 480px)"`), each its own block (C20b). The order is fixed: the
 * hover media outermost, as the extras golden nests it, then the `at` media, the `container` queries (one for each name), the env media innermost.
 */
export interface PrintedSelector {
  selector: string;
  wrappers: string[];
  /** The list prints on one line, as written (`*, ::before, ::after`; minified: `*,::before,::after`): a selector authored as one string and the unscoped floor. A list the printer composes (the themeSurface's, the scoped floor's) prints one item to a line. */
  oneLine?: true;
}

const HOVER_MEDIA = "@media (hover: hover)";

export const ENV_MEDIA: Readonly<Record<string, string>> = {
  "reduced-motion": "@media (prefers-reduced-motion: reduce)",
  "motion-safe": "@media (prefers-reduced-motion: no-preference)",
  "forced-colors": "@media (forced-colors: active)",
  "more-contrast": "@media (prefers-contrast: more)",
  print: "@media print",
};

/** A range as a media-query range (C17, C18): `max` is exclusive, `{ only }` runs to the next breakpoint (the widest one: and up); a lower edge of 0 prints nothing. `undefined`: the range holds everywhere. */
function rangeText(range: Range, edge: (name: string) => number, next: (name: string) => number | undefined, unit: (px: number) => string): string | undefined {
  let lo: number | undefined;
  let hi: number | undefined;
  if (range.only !== undefined) {
    lo = edge(range.only);
    hi = next(range.only);
  } else {
    if (range.min !== undefined) lo = edge(range.min);
    if (range.max !== undefined) hi = edge(range.max);
  }
  return windowText(lo, hi, unit);
}
/** A width window in px as a media-query range: a lower edge of 0 prints nothing; `undefined` when the window holds everywhere. */
export function windowText(lo: number | undefined, hi: number | undefined, unit: (px: number) => string): string | undefined {
  if (lo === 0) lo = undefined;
  if (lo !== undefined && hi !== undefined) return `(${unit(lo)} <= width < ${unit(hi)})`;
  if (lo !== undefined) return `(width >= ${unit(lo)})`;
  if (hi !== undefined) return `(width < ${unit(hi)})`;
  return undefined;
}

interface Alt {
  sel: string;
  hover: boolean;
  /** `hover` or `active`, or an alias member of one: what a negation reaches. */
  pointer?: boolean;
}
type Piece = Alt[];

const q = (v: string): string => `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
const attr = (name: string, value: string | undefined): string => (value === undefined ? `[${name}]` : `[${name}=${q(value)}]`);

/** A state member (one key) as a compound; an attribute list is all of them. */
function memberSel(m: StateMember): string {
  const names = (v: NonNullable<StateMember["aria"]>, prefix: string, bare: string | undefined): string => {
    if (typeof v === "string") return attr(prefix + v, bare);
    if (Array.isArray(v)) return (v as readonly string[]).map((n) => attr(prefix + n, bare)).join("");
    return Object.entries(v as Record<string, string | undefined>).map(([n, x]) => attr(prefix + n, x ?? bare)).join("");
  };
  if (m.aria !== undefined) return names(m.aria, "aria-", "true");
  if (m.data !== undefined) return names(m.data, "data-", undefined);
  if (m.class !== undefined) return `.${m.class}`;
  throw new Error(`a state member holds no aria, data or class key: ${JSON.stringify(m)}`);
}

/** Every selector of one state, native members first, then what a theme added; an alias or a `state` member expands to that state's. Hover members are marked. */
function stateAlts(name: string, states: readonly StateInfo[], inherit: { hover: boolean; pointer: boolean }, seen: readonly string[] = []): Alt[] {
  const info = states.find((s) => s.name === name);
  if (info === undefined) throw new Error(`the state ${name} is not in the context's vocabulary`);
  if (seen.includes(name)) throw new Error(`the state ${name} refers to itself`);
  const h = { hover: inherit.hover || name === "hover", pointer: inherit.pointer || name === "hover" || name === "active" };
  const native = info.core ? (CORE_STATE_MEMBERS[name] ?? []) : [];
  if (info.core && native.length === 0) throw new Error(`the css adapter has no selector for the core state ${name}`);
  const out: Alt[] = native.map((sel) => ({ sel, ...h }));
  for (const m of info.members ?? []) {
    if (m.state !== undefined) out.push(...stateAlts(m.state, states, h, [...seen, name]));
    else out.push({ sel: memberSel(m), ...h });
  }
  return out;
}

const dedupe = (list: Alt[]): Alt[] => list.filter((a, i) => list.findIndex((b) => b.sel === a.sel && b.hover === a.hover) === i);
const fresh = { hover: false, pointer: false };

/** The pieces of a state set at the element: one per state of `all`, one for `any` (the union of its states' members); `not` is the caller's. */
function statePieces(set: StateSet, states: readonly StateInfo[]): Piece[] {
  const pieces: Piece[] = (set.all ?? []).map((s) => dedupe(stateAlts(s, states, fresh)));
  if (set.any !== undefined && set.any.length > 0) pieces.push(dedupe(set.any.flatMap((s) => stateAlts(s, states, fresh))));
  return pieces;
}

const negation = (names: readonly string[] | undefined, states: readonly StateInfo[]): string => {
  const list = (names ?? []).flatMap((s) => stateAlts(s, states, fresh)).map((a) => a.sel);
  return list.length === 0 ? "" : `:not(${[...new Set(list)].join(", ")})`;
};

/** An axis value of `component`: its attribute; the axis's default value is also "the attribute absent"; an on/off axis is on when present and not `"false"`. */
function axisPiece(context: Context, ownerPath: string, component: string, axis: string, value: string, prefix: string): Piece {
  const name = attributeName(component, axis, { prefix });
  const info = context.axes[ownerPath]?.[axis];
  if (info !== undefined && info.values.length === 1 && info.values[0] === true) return [{ sel: `[${name}]:not([${name}="false"])`, hover: false }];
  const equal = attr(name, value);
  return info?.default !== undefined && String(info.default) === value ? [{ sel: `:not(${attr(name, undefined)})`, hover: false }, { sel: equal, hover: false }] : [{ sel: equal, hover: false }];
}

/** The text of a piece in a compound: one alternative bare, several one `:is(…)`. */
const text = (p: Piece, negate: string): string => (p.length === 1 ? p[0]!.sel + (p[0]!.pointer ? negate : "") : `:is(${p.map((a) => a.sel + (a.pointer ? negate : "")).join(", ")})`);

/** The rule's pieces cut in two: the rest (the hover alternatives dropped) and the hover half (the pieces holding hover keep only those); a half whose piece would be empty is absent. */
function halves(pieces: readonly Piece[]): { rest?: Piece[]; hover?: Piece[] } {
  if (!pieces.some((p) => p.some((a) => a.hover))) return { rest: [...pieces] };
  const rest = pieces.map((p) => p.filter((a) => !a.hover));
  const hover = pieces.map((p) => (p.some((a) => a.hover) ? p.filter((a) => a.hover) : p));
  return { ...(rest.every((p) => p.length > 0) && { rest }), hover };
}

/** The compound inside a `:where()`: alone, a several-alternative piece is the list itself. */
function compound(pieces: readonly Piece[], tail: string, negate: string): string {
  if (pieces.length === 1 && tail === "") return pieces[0]!.map((a) => a.sel + (a.pointer ? negate : "")).join(", ");
  return pieces.map((p) => text(p, negate)).join("") + tail;
}

/**
 * The subject of a `has`: `:has(<part class><axis><aria><state>)`; `part` is qualified (`card.root`, `button.input`). Without a part it reads any descendant (`:has(:focus-visible)`; the examples'
 * components/15-relations.ts). One alternative per half.
 */
function hasPiece(subject: Subject, context: Context, ownerComponent: string, prefix: string): Piece {
  const [component, part] = subject.part === undefined ? [ownerComponent, undefined] : subject.part.includes(".") ? (subject.part.split(".") as [string, string]) : [ownerComponent, subject.part];
  const base = part === undefined ? "" : `.${className(component, { prefix, part })}`;
  const pieces: Piece[] = [];
  for (const [n, v] of Object.entries(subject.aria ?? {})) pieces.push([{ sel: attr(`aria-${n}`, v), hover: false }]);
  for (const [axis, v] of Object.entries(subject.axis ?? {})) pieces.push(axisPiece(context, `components.${component}`, component, axis, v, prefix));
  pieces.push(...statePieces(subject.state ?? {}, context.vocabulary.states));
  const tail = negation(subject.state?.not, context.vocabulary.states);
  const { rest, hover } = halves(pieces);
  const one = (ps: Piece[], h: boolean): Alt => ({ sel: `:has(${`${base}${ps.map((p) => text(p, "")).join("")}${tail}` || "*"})`, hover: h });
  return [...(rest ? [one(rest, false)] : []), ...(hover ? [one(hover, true)] : [])];
}

/**
 * A `within` subject: its text inside the `:where()`, `.P` then its keys (aria, axis, states, a `has` kept inside the
 * subject, P11), with `disabled`'s members negated on the pointer alternatives when the read excludes it (question 208). A utility's group (`group`) is the
 * marker attribute in place of `.P`, and may read `data`. Split as the pointer cuts it: `rest` (no hover alternative), `hover` (the hover alternatives where a piece holds them).
 */
function subjectTexts(w: Within, read: ReadForm, context: Context, ownerComponent: string, prefix: string, group: boolean): { rest?: string; hover?: string; plain: string } {
  const [component, part] = w.part.includes(".") ? (w.part.split(".") as [string, string]) : [ownerComponent, w.part];
  const plain = group ? `[${modeAttributeName("group", { prefix })}]` : `.${className(component, { prefix, part })}`;
  const states = context.vocabulary.states;
  const pieces: Piece[] = [];
  for (const [n, v] of Object.entries(w.data ?? {})) pieces.push([{ sel: attr(`data-${n}`, v === "" ? undefined : v), hover: false }]);
  for (const [n, v] of Object.entries(w.aria ?? {})) pieces.push([{ sel: attr(`aria-${n}`, v), hover: false }]);
  for (const [axis, v] of Object.entries(w.axis ?? {})) pieces.push(axisPiece(context, `components.${component}`, component, axis, v, prefix));
  pieces.push(...statePieces(w.state ?? {}, states));
  if (w.has !== undefined) pieces.push(hasPiece(w.has, context, component, prefix));
  const tail = negation(w.state?.not, states);
  const exclude = read.excludeDisabled ? negation(["disabled"], states) : "";
  const { rest, hover } = halves(pieces);
  const one = (ps: Piece[]): string => `${plain}${ps.map((p) => text(p, exclude)).join("")}${tail}`;
  return { ...(rest && { rest: one(rest) }), ...(hover && { hover: one(hover) }), plain };
}

/**
 * The selector list of a `within` read: plain `:where(S) X`; the chain `:where(S) > X`, one item per further level with each hop
 * `:where(:not(.P))`, to the read's depth, then the plain fallback `:where(S) X:where(:not(.P > .X, .P > :where(:not(.P)) > .X))`. `x` is the reader's
 * selector without its pseudo-element, `xPlain` its part class.
 */
function withinList(subject: string, p: string, x: string, xPlain: string, read: ReadForm, pseudo: string): string {
  if (read.form === "plain") return `:where(${subject}) ${x}${pseudo}`;
  const depth = read.depth;
  const hops = (k: number, s: string, target: string) => `${s} > ${`:where(:not(${p})) > `.repeat(k)}${target}`;
  const levels = Array.from({ length: Math.max(1, depth) }, (_, k) => k);
  const chain = levels.map((k) => hops(k, `:where(${subject})`, `${x}${pseudo}`));
  const fallback = `:where(${subject}) ${x}:where(:not(${levels.map((k) => hops(k, p, xPlain)).join(", ")}))${pseudo}`;
  return [...chain, fallback].join(", ");
}

/** The at-rule wrappers of a condition's `at`, `container` and `env` (not hover), outermost first: the width media, the container queries, the env media. */
function wrappersOf(c: Condition, context: Context, prefix: string): string[] {
  const out: string[] = [];
  if (c.at !== undefined) {
    const sorted = [...context.breakpoints].sort((a, b) => a.px - b.px);
    const find = (n: string) => sorted.find((b) => b.name === n) ?? bad(`the breakpoint ${n}`);
    const unit = (px: number): string => (context.queryUnit === "px" ? `${px}px` : `${px / 16}${context.queryUnit}`);
    const t = rangeText(c.at, (n) => boundPx(n, context) ?? bad(`the breakpoint ${n}`), (n) => sorted.find((b) => b.px > find(n).px)?.px, unit);
    if (t !== undefined) out.push(`@media ${t}`);
  }
  for (const [name, range] of Object.entries(c.container ?? {})) {
    const info = context.containers.find((x) => x.name === name) ?? bad(`the container ${name}`);
    const px = (n: string): number => {
      const l = info.sizes[n] ?? bad(`the size ${n} of the container ${name}`);
      return l.kind === "length" && l.unit === "rem" ? l.value * context.rootSize : (l.value as number);
    };
    const sizes = Object.keys(info.sizes).map(px).sort((a, b) => a - b);
    const t = rangeText(range, px, (n) => sizes.find((v) => v > px(n)), (v) => `${v}px`);
    if (t !== undefined) out.push(`@container ${prefix === "" ? "" : `${prefix}-`}${kebab(name)} ${t}`);
  }
  for (const e of c.env ?? []) if (typeof e === "string") out.push(ENV_MEDIA[e] ?? bad(`env condition ${e}`));
  return out;
}
function bad(what: string): never {
  throw new Error(`the model has no ${what}`);
}

/** C10's order: data, aria, axis, state, env `:dir()`, has. `component` is the name the axes' attributes and a `has` read are qualified by. */
function conditionPieces(c: Condition, context: Context, ownerPath: string, component: string, prefix: string): Piece[] {
  const pieces: Piece[] = [];
  for (const [n, v] of Object.entries(c.data ?? {})) pieces.push([{ sel: attr(`data-${n}`, v === "" ? undefined : v), hover: false }]);
  for (const [n, v] of Object.entries(c.aria ?? {})) pieces.push([{ sel: attr(`aria-${n}`, v), hover: false }]);
  for (const [axis, v] of Object.entries(c.axis ?? {})) pieces.push(axisPiece(context, ownerPath, component, axis, v, prefix));
  if (c.state !== undefined) pieces.push(...statePieces(c.state, context.vocabulary.states));
  for (const e of c.env ?? []) if (typeof e !== "string") pieces.push([{ sel: `:dir(${e.dir})`, hover: false }]);
  if (c.has !== undefined) pieces.push(hasPiece(c.has, context, component, prefix));
  return pieces;
}

/**
 * The selectors of a global element rule (owner kind `global`): the element's key is a selector list as written, each item followed by one
 * `:where(…)` holding the condition (specificity stays what the author wrote) and the pseudo-element. An axis reads `data-<prefix>-<name>-<axis>`, the default value
 * also as the attribute absent. Wrappers and the hover half are a part's. `undefined` for a rule holding `mode` or `within` (an element has no part).
 */
export function printGlobalRule(rule: Rule, context: Context, prefix: string, extra: GlobalPrintOptions = {}): PrintedSelector[] | undefined {
  const c: Condition = rule.condition;
  if (c.mode !== undefined || c.within !== undefined) return undefined;
  const kind = /^globals\.(elements|reset|themeSurface|reducedMotion)(\.|$)/.exec(rule.owner.path)?.[1] ?? "elements";
  const key = rule.owner.path.replace(/^globals\.(elements|reset)\./, "");
  const list = (kind === "themeSurface" ? surfaceItems(context, prefix, extra) : kind === "reducedMotion" ? floorItems(key === "globals.reducedMotion.scoped", context, prefix, extra) : atRoot(selectorItems(key), extra)).filter((x) => x !== "");
  if (list.length === 0) return []; // all of it stands on a root this sheet has not
  const states = context.vocabulary.states;
  const pieces = conditionPieces(c, context, rule.owner.path, rule.owner.name ?? "", prefix);
  const tail = negation(c.state?.not, states);
  const negate = rule.negatesDisabled === true ? negation(["disabled"], states) : "";
  const pseudo = c.pseudo === undefined ? "" : `::${kebab(c.pseudo)}`;
  const wrap = wrappersOf(c, context, prefix);
  // an item ending in a pseudo-element keeps it last: `p:where(:hover)::first-line`, `:where(:focus-visible)::selection`
  const split = (item: string): [string, string] => {
    const m = /::[\w-]+(\([^)]*\))?$/.exec(item);
    return m === null ? [item, ""] : [item.slice(0, m.index), m[0]];
  };
  // the reset has zero specificity (ADR 0001 section 4): the list in one :where(); a pseudo-element is not valid inside it, so a list holding one prints as written (the golden's `*, ::before, ::after`)
  // a list authored as one string (a reset's or an element's key) and the unscoped floor print on one line; a composed list (themeSurface, the scoped floor) one item to a line (Q1006)
  const oneLine = list.length > 1 && (kind === "reset" || kind === "elements" || (kind === "reducedMotion" && key !== "globals.reducedMotion.scoped"));
  const mark = (xs: PrintedSelector[]): PrintedSelector[] => (oneLine ? xs.map((x) => ({ ...x, oneLine: true as const })) : xs);
  if (kind === "reset" && pieces.length === 0 && tail === "") return mark([{ selector: list.some((x) => /::|^:host$/.test(x)) ? list.join(", ") : `:where(${list.join(", ")})`, wrappers: wrap }]);
  if (pieces.length === 0 && tail === "") return mark([{ selector: list.map((x) => `${x}${pseudo}`).join(", "), wrappers: wrap }]);
  const { rest, hover } = halves(pieces);
  const written = (ps: Piece[]): string =>
    list
      .map((x) => {
        const [base, last] = split(x);
        return `${base}:where(${compound(ps, tail, negate)})${last}${pseudo}`;
      })
      .join(", ");
  const out: PrintedSelector[] = [];
  if (rest !== undefined) out.push({ selector: written(rest), wrappers: wrap });
  if (hover !== undefined) out.push({ selector: written(hover), wrappers: [HOVER_MEDIA, ...wrap] });
  return mark(out);
}

/** What the printer of a global rule reads besides the rule: the subjects core found (`core.surfaceSubjects(model)`), the rules the parts' selectors print from, and the config's root (default `:root`). */
export interface GlobalPrintOptions {
  root?: string;
  /** The sheet's own core, when it has one (`sheetCore`): its root and the names of its mode attributes. */
  core?: Pick<Core, "modeAttributeName">;
  subjects?: SurfaceSubjects;
  scopes?: readonly string[];
}

/** The scope elements of the brand mode: the bare attribute (every brand, the default too), and the extra selector each value was written with. */
function brandScopes({ subjects, core }: GlobalPrintOptions, prefix: string): string[] {
  const b = subjects?.brand;
  return b === undefined ? [] : [`[${(core?.modeAttributeName ?? modeAttributeName)("brand", { prefix })}]`, ...Object.values(b.selectors)];
}

/**
 * The selector list of `themeSurface`: the root, every element that carries the theme mode's attribute, every part whose `sets` fixes that mode (a conditioned `sets` only under its condition),
 * and the brand mode's scope elements (an island's own scope element is printed by the island, in its scope layer).
 */
/** The theme root as a list: empty in a sheet that has none. */
const rootItems = ({ root, core }: GlobalPrintOptions): string[] => (core !== undefined && rootOf(core) !== ":root" ? (rootOf(core) === "none" ? [] : [rootOf(core)]) : [root ?? ":root"]);
function surfaceItems(context: Context, prefix: string, extra: GlobalPrintOptions): string[] {
  const out = rootItems(extra);
  const subjects = extra.subjects;
  if (subjects?.themeMode !== undefined) out.push(`[${(extra.core?.modeAttributeName ?? modeAttributeName)(subjects.themeMode.name, { prefix })}]`);
  for (const r of subjects?.parts ?? [])
    for (const p of printPartRule(r, context, prefix) ?? []) for (const item of selectorItems(p.selector)) if (p.wrappers.length === 0 && !out.includes(item)) out.push(item);
  for (const x of brandScopes(extra, prefix)) if (!out.includes(x)) out.push(x);
  return out;
}
/** An author's `:root` in this sheet: the host where the theme is its own root in a shadow root, nothing where the root is the page's. */
const atRoot = (items: readonly string[], extra: GlobalPrintOptions): readonly string[] => (items.includes(":root") && extra.core !== undefined && rootOf(extra.core) !== ":root" ? items.flatMap((x) => (x === ":root" ? rootItems(extra) : [x])) : items);
/**
 * The floor's selector list: every element and pseudo-element, or with `"scoped"` the theme root, its scope elements (the islands, the brand mode's) and what is below them, the roots' own
 * pseudo-elements too.
 */
function floorItems(scoped: boolean, context: Context, prefix: string, extra: GlobalPrintOptions): string[] {
  // in a shadow root the theme's scope is the whole tree, and its host where the theme is its own root
  if (!scoped || (extra.core !== undefined && rootOf(extra.core) !== ":root")) return [...(extra.core !== undefined && rootOf(extra.core) === ":host" ? [":host"] : []), "*", "::before", "::after"];
  const roots = [...rootItems(extra), ...(extra.subjects?.islands ?? extra.scopes ?? []).map((n) => `[${(extra.core?.modeAttributeName ?? modeAttributeName)("brand", { prefix })}="${n}"]`), ...brandScopes(extra, prefix)];
  const w = `:where(${roots.join(", ")})`;
  return [w, `${w}::before`, `${w}::after`, `${w} *`, `${w} ::before`, `${w} ::after`];
}

/** The `container` declaration a container prints: its prefixed name and its type (`container: df-card / inline-size`). */
export function containerDeclaration(container: Container, prefix: string): string {
  return `container: ${prefix === "" ? "" : `${prefix}-`}${kebab(container.name)} / ${container.type}`;
}

/**
 * The rules that establish one container: its declaration on each part that establishes it (`.df-card`,
 * `.df-card-body`), then the anchor class `.<prefix>-cq-<name>` that establishes it on any element, for hand-written markup. No at-rules.
 */
export function containerRules(container: Container, prefix: string): { selector: string; declaration: string }[] {
  const declaration = containerDeclaration(container, prefix);
  return [
    ...(container.establishedBy ?? []).map((e) => ({ selector: `.${className(e.component, { prefix, part: e.part })}`, declaration })),
    { selector: `.${containerAnchorName(container.name, { prefix })}`, declaration },
  ];
}

/**
 * The selectors of a part rule (owner kind `part`): `.<prefix>-<component>[-<part>]` then, when the condition has keys, one `:where(…)` holding them. Two items when the condition's `any`/alias holds hover and other members:
 * the rest first, then the hover half with the hover media in its `wrappers`. `undefined` for a rule holding `within` or `mode` (a mode prints through variables). The at-rules come in `wrappers`.
 */
export function printPartRule(rule: Rule, context: Context, prefix: string): PrintedSelector[] | undefined {
  if (rule.condition.mode !== undefined) return undefined;
  const component = rule.owner.path.replace(/^components\./, "");
  return printOn(rule, `.${className(component, { prefix, part: rule.part ?? "root" })}`, context, component, prefix);
}
/**
 * A part rule's selectors with `base` where its own class stands as the element the rule styles, for a printer that writes the rule on another selector (the SCSS part mixins). The class of another element stays,
 * also when it is the same part's (a menu inside a menu). `condition` may be the rule's own less an axis.
 */
export function printPartOn(base: string, part: Pick<Rule, "condition" | "read" | "negatesDisabled"> & { component: string; part: string }, context: Context, prefix: string): PrintedSelector[] {
  const { component, part: name, ...rest } = part;
  return printOn({ owner: { kind: "part", path: `components.${component}` }, part: name, declarations: [], order: 0, band: "base", source: `components.${component}.parts.${name}`, ...rest } as unknown as Rule, base, context, component, prefix);
}
/** The selectors of a rule on the class `base`, whatever its `mode`: a part's, or a utility's. */
function printOn(rule: Rule, base: string, context: Context, component: string, prefix: string): PrintedSelector[] {
  const c: Condition = rule.condition;
  const states = context.vocabulary.states;

  const pieces = conditionPieces(c, context, rule.owner.path, component, prefix);
  const tail = negation(c.state?.not, states);
  const negate = rule.negatesDisabled === true ? negation(["disabled"], states) : "";
  const pseudo = c.pseudo === undefined ? "" : `::${kebab(c.pseudo)}`;
  const wrap = wrappersOf(c, context, prefix);

  if (c.within !== undefined) {
    // any ancestor marked as a group counts, a disabled one too
    const group = rule.owner.kind === "utility" && c.within.part === "group";
    const read: ReadForm = group ? { form: "plain", excludeDisabled: false } : rule.read ?? bad(`read descriptor on the rule ${rule.source} holding within (core puts one on every such rule)`);
    const subject = subjectTexts(c.within, read, context, component, prefix, group);
    const own: { rest?: Piece[]; hover?: Piece[] } = pieces.length === 0 && tail === "" ? { rest: [] } : halves(pieces);
    const x = (ps: Piece[]): string => (ps.length === 0 && tail === "" ? base : `${base}:where(${compound(ps, tail, negate)})`);
    const out: PrintedSelector[] = [];
    // Q496 over two sides: the rest is neither side's hover alternatives; the hover media holds every other combination: the subject's hover half
    // with the reader whole, and the subject's rest with the reader's hover half
    const ownAll = own.hover === undefined ? own.rest! : pieces;
    if (subject.rest !== undefined && own.rest !== undefined) out.push({ selector: withinList(subject.rest, subject.plain, x(own.rest), base, read, pseudo), wrappers: wrap });
    const inHover: string[] = [];
    if (subject.hover !== undefined) inHover.push(withinList(subject.hover, subject.plain, x(ownAll), base, read, pseudo));
    if (own.hover !== undefined && subject.rest !== undefined) inHover.push(withinList(subject.rest, subject.plain, x(own.hover), base, read, pseudo));
    if (inHover.length > 0) out.push({ selector: inHover.join(", "), wrappers: [HOVER_MEDIA, ...wrap] });
    return out;
  }
  if (pieces.length === 0 && tail === "") return [{ selector: `${base}${pseudo}`, wrappers: wrap }];
  const { rest, hover } = halves(pieces);
  const written = (ps: Piece[]): string => `${base}:where(${compound(ps, tail, negate)})${pseudo}`;
  const out: PrintedSelector[] = [];
  if (rest !== undefined) out.push({ selector: written(rest), wrappers: wrap });
  if (hover !== undefined) out.push({ selector: written(hover), wrappers: [HOVER_MEDIA, ...wrap] });
  return out;
}

// ---- modes, as the tokens layer and the utilities read them

export type Mode = string | boolean;
/** The query a mode value is bound to: a named value's `bind` entry, an on/off mode's `bind` for `true` (on while the query holds and no attribute is set). */
export const boundBy = (info: ModeInfo, value: Mode): { feature: string; value: string } | undefined => (info.kind === "values" ? (typeof value === "string" ? info.bind?.[value] : undefined) : value === true ? info.bind : undefined);
/** The selector of one mode value's block: `[data-<prefix>-<mode>="<value>"]`, an on/off mode's on block `[data-m]:not(:where([data-m="false"]))` and off block `[data-m="false"]`. Asserts (0,1,0). */
export function modeSelector(core: Pick<Core, "modeAttributeName" | "kebab">, prefix: string, mode: string, value: Mode): string {
  const attr = core.modeAttributeName(mode, { prefix });
  return assertTokenSelector(value === true ? `[${attr}]:not(:where([${attr}="false"]))` : `[${attr}="${core.kebab(String(value))}"]`);
}
/** The selectors of one mode value's block in this sheet: `modeSelector`, and in a shadow root the host that carries the attribute. */
export const modeSelectors = (core: Pick<Core, "modeAttributeName" | "kebab">, prefix: string, mode: string, value: Mode): string[] => carriers(core, modeSelector(core, prefix, mode, value)).map(assertTokenSelector);
/** What a binding asks of the root: no attribute of the mode. */
export const unsetCondition = (core: Pick<Core, "modeAttributeName">, prefix: string, mode: string): string => `:not(:where([${core.modeAttributeName(mode, { prefix })}]))`;
/** A binding's selector: the root with no attribute of the mode, `undefined` in a sheet that has no root. Asserts (0,1,0). */
export function bindingSelector(core: Pick<Core, "modeAttributeName">, prefix: string, mode: string): string | undefined {
  const at = onRoot(core, unsetCondition(core, prefix, mode));
  return at === undefined ? undefined : assertTokenSelector(at);
}
/** `setsSelectors` per model (its rules) and question: a mode-prefixed utility family asks it for each of its thousands of classes. */
const SETS = new WeakMap<readonly Rule[], Map<string, readonly string[]>>();
/**
 * The selectors of the parts whose `sets` fixes `mode` to `value`, in rule order; `conditioned` picks the rules with a condition (printed after the unconditioned ones). A `within` read prints a list: it is split at its top-level commas and each item must be one selector at (0,1,0) (a comma inside `:where()` is fine).
 */
export function setsSelectors(model: ThemeModel, prefix: string, mode: string, value: Mode, conditioned: boolean): readonly string[] {
  const known = SETS.get(model.rules) ?? new Map<string, readonly string[]>();
  SETS.set(model.rules, known);
  const key = JSON.stringify([prefix, mode, String(value), conditioned]);
  const hit = known.get(key);
  if (hit !== undefined) return hit;
  const items = new Set<string>();
  for (const r of model.rules) {
    if (r.owner.kind !== "part" || r.sets === undefined) continue;
    const fixed = r.sets[mode];
    if (fixed === undefined || String(fixed) !== String(value) || (Object.keys(r.condition).length > 0) !== conditioned) continue;
    const printed = printPartRule(r, model.context, prefix);
    // core refuses every condition on a `sets` that would print no selector or at-rules (state, mode, at, env, aria, data, has)
    if (printed === undefined || printed.some((p) => p.wrappers.length > 0)) throw new Error(`a sets rule of ${r.source} printed no selector or at-rules: core lets only axis and within conditions through`);
    for (const p of printed)
      for (const item of selectorItems(p.selector)) {
        const [a, b, c] = specificityOf(item);
        if (a !== 0 || b !== 1 || c !== 0) throw new Error(`a sets selector prints at (0,1,0), and ${item} is (${a},${b},${c})`);
        items.add(item);
      }
  }
  const list = [...items];
  known.set(key, list);
  return list;
}

/**
 * The selectors of a utility rule (owner kind `utility`): its class (`owner.selector`), its own states, `data`, `aria` and direction in one `:where()` as a part's, its at-rules in `wrappers`, every item at (0,1,0).
 * - a mode (`dark:`): on or below an element that carries the attribute's value, or a part whose `sets` fixes it: `.x:where([data-<prefix>-theme="dark"], [data-<prefix>-theme="dark"] *)`, every carrier in the one `:where()`.
 *   A bound value is a second entry in its media query, on a root with no attribute of the mode. Every element that carries the value counts, not the nearest;
 * - a group (`group-hover:`): `:where([data-<prefix>-group]:hover) .x`, below the marked element, never on it.
 * Each mode is a `:where()` of its own on the class, so two modes, or a mode and a group, may nest in any order.
 */
export function printUtilityRule(rule: Rule, model: ThemeModel, prefix: string, core: Pick<Core, "modeAttributeName" | "kebab"> = { modeAttributeName, kebab }): PrintedSelector[] {
  const x = rule.owner.selector ?? bad(`selector on the utility rule ${rule.source}`);
  // one way per mode and source of its value (the attribute, the media query), multiplied
  let ways: { modes: string[][]; media: string[] }[] = [{ modes: [], media: [] }];
  for (const [mode, value] of Object.entries(rule.condition.mode ?? {})) {
    const bound = boundBy(model.context.modes[mode] ?? bad(`the mode ${mode}`), value);
    const setters = [...modeSelectors(core, prefix, mode, value), ...setsSelectors(model, prefix, mode, value, false), ...setsSelectors(model, prefix, mode, value, true)];
    const unset = bindingSelector(core, prefix, mode);
    ways = ways.flatMap((w) => [
      { modes: [...w.modes, [...new Set(setters)]], media: w.media },
      ...(bound === undefined || unset === undefined ? [] : [{ modes: [...w.modes, [unset]], media: [...w.media, `@media (${bound.feature}: ${bound.value})`] }]),
    ]);
  }
  return ways.flatMap(({ modes, media }) =>
    printOn(rule, x + modes.map((ms) => `:where(${ms.flatMap((m) => (m.startsWith(":host") ? [`${m} *`] : [m, `${m} *`])).join(", ")})`).join(""), model.context, "", prefix).map((p) => ({
      ...p,
      wrappers: p.wrappers[0] === HOVER_MEDIA ? [HOVER_MEDIA, ...media, ...p.wrappers.slice(1)] : [...media, ...p.wrappers],
    })),
  );
}

/** The anchor a structure owner's rules print on, from the owner's path (`layout.structures.columns.row`, `.stacks.bar`, `.container`): a local copy of core's rule (`core/names/structure.ts`; the adapter entry does not export it). A test holds it equal to the manifest's. */
export function structureAnchor(path: string): string {
  const [, , kind, leaf] = path.split(".") as [string, string, string, string | undefined];
  return kind === "columns" ? (leaf ?? kind) : leaf === undefined ? kind : `${kind.replace(/s$/, "")}-${leaf}`;
}

/**
 * The selector of a structural rule (owner kind `structural`): the anchor class and, for each axis value the rule names, one `:where([data-<prefix>-<anchor>-<axis>="<value>"])` (P4,
 * every structure value inside `:where()`). An axis the owner lists in `responsive` read at a `min` breakpoint has that breakpoint's attribute (`-span-md`) inside the breakpoint's `@media`; any other axis keeps its plain
 * attribute and its `at` is only the wrapper. Throws for a condition key a structure does not have.
 */
export function printStructuralRule(rule: Rule, context: Context, prefix: string): PrintedSelector[] {
  const c: Condition = rule.condition;
  for (const k of Object.keys(c)) if (k !== "at" && k !== "axis") throw new Error(`a structure rule has no ${k} condition`);
  const anchor = structureAnchor(rule.owner.path);
  const responsive = rule.owner.responsive ?? [];
  const keys = Object.entries(c.axis ?? {}).map(([axis, v]) => {
    const atKeys = Object.keys(c.at ?? {});
    if (responsive.includes(axis) && c.at !== undefined && (atKeys.length !== 1 || c.at.min === undefined)) throw new Error(`the responsive axis ${axis} of ${anchor} is read from a breakpoint up (at: { min }), not at ${JSON.stringify(c.at)}`);
    const name = attributeName(anchor, responsive.includes(axis) && c.at?.min !== undefined ? `${axis}-${c.at.min}` : axis, { prefix });
    return `:where(${attr(name, String(v))})`;
  });
  return [{ selector: `.${className(anchor, { prefix })}${keys.join("")}`, wrappers: wrappersOf(c, context, prefix) }];
}

/** What `selector` takes besides the rule, the model and core: the prefix, the strategy (`composed`; `atomic` is), and the config's root for `themeSurface` and the scoped floor (default `:root`). @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
export interface SelectorOptions {
  prefix: string;
  strategy?: "composed" | "atomic";
  root?: string;
}

/**
 * Returns the rule's selectors, each with its at-rules outermost first (`PrintedSelector[]`), the hover-media half first (it leads an `any` in canonical state order, the golden's); `undefined` for a part or global rule
 * holding `mode` (it prints through variables). The CSS family's own `selector` helper, mirroring `layerOf(rule, model)`: a component part's selector (`printPartRule`: the part
 * class with its condition in one `:where()`, a `within` read plain or chained and nesting-safe per its `read` form) or a global rule's (`printGlobalRule`), with the context, the surface subjects
 * (`core.surfaceSubjects`) and the islands taken from the model, so `themeSurface` always lists every subject. A structural rule's (`printStructuralRule`: the anchor and its axis attributes) and a utility rule's (`printUtilityRule`: its class, under its prefix's condition). A mixin's rule has no selector (it prints folded into its parts, `compose`): it throws, as does `atomic`.
 * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
 */
export function selector(rule: Rule, model: ThemeModel, core: Pick<Core, "surfaceSubjects">, options: SelectorOptions): PrintedSelector[] | undefined {
  const { prefix, strategy = "composed" } = options;
  if (strategy !== "composed") throw new Error(`strategy ${JSON.stringify(strategy)} is not printed yet: atomic arrives in a later release (M4.1); use "composed"`);
  const kind = rule.owner.kind;
  if (kind === "structural") return printStructuralRule(rule, model.context, prefix);
  if (kind !== "part" && kind !== "global" && kind !== "utility") throw new Error(`selector() prints part, global, structural and utility rules; ${rule.source} is a ${kind} rule (it prints folded into the parts that use it, core.compose)`);
  const names = { modeAttributeName, kebab, ...core };
  const out = kind === "utility" ? printUtilityRule(rule, model, prefix, names) : kind === "part" ? printPartRule(rule, model.context, prefix) : printGlobalRule(rule, model.context, prefix, { subjects: core.surfaceSubjects(model), core: names, ...(options.root !== undefined && { root: options.root }) });
  return out === undefined ? undefined : [...out].sort((a, b) => Number(b.wrappers[0] === HOVER_MEDIA) - Number(a.wrappers[0] === HOVER_MEDIA));
}
