// core's schema builder (ADR 0002 decision 2, ported from the P7 S2 probe). Each node checks data collect-all and
// derives its child-theme form with `partial()` (decision 11). Internal in 0.2. The TS and JSON Schema emitters
// (`emit-ts.ts`, `emit-json.ts`) switch on `tag`: nodes carry no emit methods. Message codes, levels and order are M1.T1.S2's (an Issue's `kind`
// is what S2 maps to a code). No node is mutated after it is made: wrappers return new values.
import type { Code } from "../messages/index.js";
import type { PathSegment } from "./path.js";
import { kebab } from "../names/index.js";
import { nearest } from "./nearest.js";
import { hasOwn } from "../is-obj.js";

// Static types (63c): every node carries the TypeScript type of the data it accepts in a phantom field `__type`
// (never set at runtime); `Infer<node>` reads it. The runtime `partial()` is the source of truth for a child theme;
// `PartialOf` is a plain approximation (S3's emitted `RawThemePartial` is the exact type).

/** What went wrong; each kind maps to a code and a level. */
export type IssueKind = "type" | "missing" | "unknown-key" | "near-key" | "range" | "pattern" | "reserved" | "literal" | "no-branch" | "function" | "clash" | "retired";

/** One fault the check found. `path` segments are keys, or list indexes (numbers). */
export interface Issue {
  path: PathSegment[];
  kind: IssueKind;
  problem: string;
  fix?: string;
  /** A code that replaces the kind's own (a node's message sets it). */
  code?: Code;
  /** A safe fix: replace the value at `path` with `value` (the text's `edit`, placed). */
  edit?: { path: PathSegment[]; value?: unknown; rename?: string };
  /** The other entries the fault is about (the first of two names that print the same). */
  sources?: PathSegment[][];
}

export type Path = readonly PathSegment[];
/** An issue a `refine` rule finds: its path is relative to the object; the kind defaults to `type` (a wrong form: `shape.wrong-form`). */
/** The list a check pushes its issues to, with the composed grammar's data a hint may use (`hints`: set by `checkSink`, read by a `typeHint`). */
export interface CheckSink extends Array<Issue> {
  readonly hints?: unknown;
  /** The theme checked is the author's own file (not a merged one, a loaded parent or a brand): a key a merge writes (`seedKeep`) is not theirs to write. */
  readonly authored?: boolean;
}
/** The fix for an `internal` key written in the author's own file. */
export const INTERNAL_FIX = "remove it: Refract sets this key itself when a child theme changes a parent's seed; to build on a published theme, write extends";
/** A sink for one check run over a grammar whose root carries `hints`. */
export const checkSink = (hints?: unknown, authored?: boolean): CheckSink => Object.assign([] as Issue[], hints === undefined ? {} : { hints }, authored ? { authored } : {});

export interface RefineIssue {
  path?: PathSegment[];
  kind?: IssueKind;
  text: IssueText;
}
/** A message a caller supplies: the two parts stay separate (the value may contain any text). */
export interface IssueText {
  problem: string;
  fix?: string;
  /** Replaces the code of the kind (e.g. a name node codes its pattern issue `name.invalid`). */
  code?: Code;
  /** A safe fix at the place the issue is reported: replace its value with `value`. */
  edit?: { value?: unknown; rename?: string };
}

/** The one wording of two names that print the same: the later one first, the earlier one is the issue's source. */
export const clashText = (later: string, earlier: string, kb: string): IssueText =>
  later === earlier ? { problem: `${show(later)} is written twice`, fix: "remove one" } : { problem: `${show(later)} and ${show(earlier)} print the same name (${kb})`, fix: "rename one" };

interface NodeBase<T = unknown> {
  /** Type-only: the type of the data this node accepts. Never set at runtime. */
  readonly __type?: T;
  /** A value replaced whole in a merge: its partial is itself. @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly atomic?: boolean;
  /** What a value here refers to (a token path, a breakpoint, a state name, ...): a mark like `atomic`. `core/model/refs.ts` walks the grammar by it. @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly reads?: ReadKind;
  /** What a generator key's data makes (`generates()`): the model's reference pass asks the grammar, so core names no generator. @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly generates?: Generates;
  /** The entries of this map are page-wide: a scoped child (an island, a `route: "mode"` child) may add one but not replace or remove an inherited one (`pageWide()`). @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly pageWide?: PageWide;
  /** Data of the composed grammar a hint may use (set on a root by its composition; `checkShape` puts it on the check's sink). @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly hints?: unknown;
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  check(value: unknown, path: Path, issues: Issue[]): void;
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  partial?(): AnyNode;
}

/**
 * What a node's value (or, on a map's key node, the key) names elsewhere in the theme (`reads()`): `token` a token path; `alias` a string that is a
 * reference when it is JSON's `"{path}"`; `mixin` a mixin path; `breakpoint` a breakpoint name; `at-key` a breakpoint name or `@container/size`;
 * `container-size` `"container/size"`; `container` a map of container → size or range; `mode` a map of mode → value (or value → entry);
 * `mode-value` `value` or `mode=value`; `state` a state name (a core state or an alias); `every-breakpoint` the value `true` (utilities `at: true`, a responsive axis) or `"fixed"` (a container's base): every breakpoint of the theme is read, no name; `pair` a light/dark pair (it names the theme mode, which the registry holds); `family-token` a token name inside a utility family's domain (`ink` for `colors.ink`; a full path is read as written); `local` a component variable read (`{ local: "gap" }`); `var-def` (on a map's key node) a component variable the map sets; `scope` a node that owns variables (a component, a component mixin): the reads and sets inside it belong to it; `literal` a string a value holds (the model's literal check reads these); `literal-escaped` the text of `{ literal }`, the author's escape; `var-name` the name of a `{ var }`; `css-property` the name of a CSS property; `css` a block of `css` declarations (property → value): the model's catalogue check reads it; `link:<path>` a name that is a token of `<path>` (`link:animation.keyframes`: "fade-in" is `animation.keyframes.fade-in`).
 */
export type ReadKind = `link:${string}` | "token" | "alias" | "mixin" | "breakpoint" | "at-key" | "container-size" | "container" | "mode" | "mode-value" | "state" | "pair" | "every-breakpoint" | "family-token" | "local" | "var-def" | "scope" | "literal" | "literal-escaped" | "var-name" | "css" | "css-property";

/** A key of an object: the node plus whether the key may be absent. Optionality belongs to the key, not the node. */
export interface Prop<N extends AnyNode = AnyNode, O extends boolean = boolean, TO extends boolean = boolean> {
  readonly node: N;
  readonly optional: O;
  /** Fix text when the key is required and missing. @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly missingHint?: string;
  /** The safe fix when the key is required and missing: the value `--fix` inserts (only `format`). @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly missingEdit?: { value: unknown };
  /** Required in the data but optional in the TS type (a key a helper injects, such as `format`). @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly tsOptional?: TO;
  /** Optional in the data, required in the TS type (a child theme's `extends`: set by `tsKeep` in `partial()`). @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly tsRequired?: boolean;
}
type AnyProp = Prop<AnyNode, boolean, boolean>;

export interface StrNode extends NodeBase<string> {
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly tag: "str";
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly opts: StrOptions;
}
export interface NumNode extends NodeBase<number> {
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly tag: "num";
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly opts: NumOptions;
}
export interface BoolNode extends NodeBase<boolean> {
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly tag: "bool";
}
export interface LitNode<V extends string | number | boolean = string | number | boolean> extends NodeBase<V> {
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly tag: "lit";
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly value: V;
}
export interface OneOfNode<V extends string | number = string | number> extends NodeBase<V> {
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly tag: "oneof";
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly values: readonly V[];
}
export interface UnknownNode extends NodeBase<unknown> {
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly tag: "unknown";
}
export interface NilNode extends NodeBase<null> {
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly tag: "nil";
}
export interface ArrNode<T = unknown> extends NodeBase<readonly T[]> {
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly tag: "arr";
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly item: AnyNode;
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly opts: ArrOptions;
  /** With `partialItems` the items become partial too; the type here keeps `T` (see PartialOf). @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  partial(): ArrNode<T>;
}
/** `rec(...)` is an ObjNode with no props and a `rest`; it has no tag of its own. */
export interface ObjNode<T = unknown> extends NodeBase<T> {
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly tag: "obj";
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly props: Readonly<Record<string, AnyProp>>;
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly opts: ObjOptions;
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  partial(): ObjNode<PartialOf<T>>;
}
export interface ChoiceNode<T = unknown> extends NodeBase<T> {
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly tag: "choice";
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly cases: readonly Case[];
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly opts: ChoiceOptions;
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  partial(): ChoiceNode<PartialOf<T>>;
}
export interface DefNode<T = unknown> extends NodeBase<T> {
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly tag: "def";
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  readonly name: string;
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  get(): AnyNode;
  /** @experimental Experimental as the builder's own workings: a 0.2.x patch may change it, with a changelog note. */
  partial(): DefNode<PartialOf<T>>;
}
/** Every node there is: switch on `tag`. */
export type AnyNode = StrNode | NumNode | BoolNode | LitNode | OneOfNode | UnknownNode | NilNode | ArrNode | ObjNode | ChoiceNode | DefNode;
/** A node that accepts data of type `T`. */
export type SchemaNode<T = unknown> = AnyNode & { readonly __type?: T };
/** The type of the data a node accepts. */
export type Infer<N> = N extends { readonly __type?: infer T } ? T : never;

/** A plain approximation of a child theme's type: every key optional, a map value may be `null`; lists stay whole. */
export type PartialOf<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? { [K in keyof T]?: PartialOf<T[K]> | (string extends keyof T ? null : never) }
    : T;

type Simplify<T> = { [K in keyof T]: T[K] } & {};
type PropType<P> = P extends { readonly node: infer N } ? Infer<N> : Infer<P>;
type IsOptional<P> = P extends { readonly node: unknown } ? (P extends { readonly optional: true } ? true : P extends { readonly tsOptional?: false } ? false : true) : false;
export type PropsOf<P> = Simplify<
  { [K in keyof P as IsOptional<P[K]> extends true ? never : K]: PropType<P[K]> } & { [K in keyof P as IsOptional<P[K]> extends true ? K : never]?: PropType<P[K]> }
>;
type ObjType<P, V> = [V] extends [never]
  ? PropsOf<P>
  : PropsOf<P> & { [k: string]: Infer<V> | { [K in keyof P]: PropType<P[K]> }[keyof P] | undefined };

/** Where the child-theme markers go (A0002). */
export const MARKER_PLACES = "markers go on a token, a token child, a component, a part, a mixin or an axis value";
export const isPlain = (v: unknown): v is Record<string, unknown> => {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return false;
  const proto: unknown = Object.getPrototypeOf(v);
  return proto === null || Object.getPrototypeOf(proto) === null;
};
const has = (o: object, k: string): boolean => hasOwn(o, k);
export const show = (v: unknown): string => {
  if (typeof v === "string") return JSON.stringify(v);
  if (Array.isArray(v)) return "an array";
  if (v === null) return "null";
  if (isPlain(v)) return "an object";
  if (typeof v === "function") return "a function";
  if (typeof v === "object") {
    const name = (v as { constructor?: { name?: unknown } }).constructor?.name;
    return `a ${typeof name === "string" && name ? name : "non-plain object"}`;
  }
  return String(v);
};

function push(issues: Issue[], path: Path, kind: IssueKind, problem: string, fix?: string, code?: Code, extra?: { edit?: { value?: unknown; rename?: string }; sources?: PathSegment[][] }): void {
  const issue: Issue = { path: [...path], kind, problem };
  if (fix) issue.fix = fix;
  if (code) issue.code = code;
  if (extra?.edit) issue.edit = extra.edit.rename !== undefined ? { path: [...path], rename: extra.edit.rename } : { path: [...path], value: extra.edit.value };
  if (extra?.sources) issue.sources = extra.sources;
  issues.push(issue);
}
const pushMessage = (issues: Issue[], path: Path, kind: IssueKind, m: IssueText, fix: string, sources?: PathSegment[][]): void => push(issues, path, kind, m.problem, m.fix ?? fix, m.code, { ...(m.edit && { edit: m.edit }), ...(sources && { sources }) });
/** A function is never theme data: one issue, whatever the node. True when it pushed. */
function fnIssue(v: unknown, p: Path, e: Issue[]): boolean {
  if (typeof v !== "function") return false;
  push(e, p, "function", "a function is not theme data", "write a registered name with its parameters (a theme is plain data: JSON can hold it)");
  return true;
}

export { editDistance, nearest } from "./nearest.js";

/**
 * The near-key rule for a child name: a candidate of 5 or more characters by `nearest`; a candidate of exactly
 * 4 characters only when `k` is it with one pair of neighbouring characters swapped.
 */
export function nearKey(k: string, keys: readonly string[]): string | undefined {
  const long = nearest(k, keys.filter((c) => c.length >= 5));
  if (long) return long;
  const lk = k.toLowerCase();
  return keys.find((c) => {
    if (c.length !== 4 || c === k || lk.length !== 4) return false;
    const lc = c.toLowerCase();
    if (lc === lk) return false;
    for (let i = 0; i < 3; i++) if (lk === lc.slice(0, i) + lc[i + 1]! + lc[i]! + lc.slice(i + 2)) return true;
    return false;
  });
}

// ---- leaves (a leaf has no partial: it stays as it is)

export interface StrOptions {
  pattern?: RegExp;
  notIn?: readonly string[];
  /** Maps a value before `notIn` compares it (the entries of `notIn` are mapped too): reserved names compare kebab forms. */
  notInBy?: (v: string) => string;
  /** Describes the kind of value in "expected …". Default "a string". */
  what?: string;
  typeHint?: (v: unknown) => string | undefined;
  /** The issue for a reserved value; `path` is where it was written (a slot's name, for a message that names it). */
  notInMsg?: (v: string, path: Path) => IssueText;
  patternMsg?: (v: string) => IssueText;
  /** The TS type instead of `string` (`"hover" | … | (string & {})` for completion); the check is unchanged. */
  tsType?: string;
  /** As a map's key, the TS index-signature key type (`` `${string}.${string}` ``) instead of `string`. */
  tsKey?: string;
  /** The string is the `ref` of a value object: the TS emitter writes its `tokenPath` option there (default `string`). The check and the JSON emitter ignore it. */
  tsPath?: boolean;
}
export function str(o: StrOptions = {}): StrNode {
  // One regex dialect: the `u` flag, the one the JSON Schema validators use. A source invalid under `u` throws here.
  const re = o.pattern && new RegExp(o.pattern.source, "u");
  return {
    tag: "str",
    opts: o,
    check(v, p, e) {
      if (fnIssue(v, p, e)) return;
      if (typeof v !== "string") return push(e, p, "type", `expected ${o.what ?? "a string"}, got ${show(v)}`, o.typeHint?.(v) ?? `write ${o.what ?? "a string"}`);
      if (o.notIn && (o.notInBy ? o.notIn.map(o.notInBy).includes(o.notInBy(v)) : o.notIn.includes(v))) return pushMessage(e, p, "reserved", o.notInMsg?.(v, p) ?? { problem: `${show(v)} is reserved` }, "rename it");
      if (re && !re.test(v)) pushMessage(e, p, "pattern", o.patternMsg?.(v) ?? { problem: `${show(v)} is not in the allowed form` }, "rename it to match the allowed form");
    },
  };
}

export interface NumOptions {
  /** Whole numbers only (JSON Schema `integer`). */
  int?: true;
  /** Exclusive lower bound. */
  gt?: number;
  min?: number;
  max?: number;
  rangeMsg?: (v: number) => IssueText;
}
const rangeFix = (o: NumOptions): string =>
  o.gt !== undefined ? `use a value above ${o.gt}` : o.min !== undefined && o.max !== undefined ? `use a value from ${o.min} to ${o.max}` : o.min !== undefined ? `use a value of at least ${o.min}` : `use a value of at most ${o.max}`;
export function num(o: NumOptions = {}): NumNode {
  return {
    tag: "num",
    opts: o,
    check(v, p, e) {
      if (fnIssue(v, p, e)) return;
      if (typeof v !== "number") return push(e, p, "type", `expected a number, got ${show(v)}`, "write a number");
      if (!Number.isFinite(v)) return push(e, p, "type", `expected a finite number, got ${String(v)}`, "write a number");
      if (o.int && !Number.isInteger(v)) return pushMessage(e, p, "range", o.rangeMsg?.(v) ?? { problem: `${v} is not a whole number` }, "write a whole number");
      if ((o.gt !== undefined && v <= o.gt) || (o.min !== undefined && v < o.min) || (o.max !== undefined && v > o.max))
        pushMessage(e, p, "range", o.rangeMsg?.(v) ?? { problem: o.gt !== undefined && o.min === undefined && o.max === undefined ? `${v} is not above ${o.gt}` : `${v} is outside ${o.min ?? o.gt ?? "-∞"}–${o.max ?? "∞"}` }, rangeFix(o));
    },
  };
}

export function bool(): BoolNode {
  return { tag: "bool", check: (v, p, e) => void (!fnIssue(v, p, e) && typeof v !== "boolean" && push(e, p, "type", `expected true or false, got ${show(v)}`, "write true or false")) };
}

export function lit<const V extends string | number | boolean>(value: V, o: { msg?: (v: unknown) => IssueText } = {}): LitNode<V> {
  return {
    tag: "lit",
    value,
    check(v, p, e) {
      if (fnIssue(v, p, e) || v === value) return;
      pushMessage(e, p, "literal", o.msg?.(v) ?? { problem: `expected ${JSON.stringify(value)}, got ${show(v)}` }, `write ${JSON.stringify(value)}`);
    },
  };
}

/** One of a few strings or numbers (a literal union). The issue is a `literal` one; its fix lists the values. */
export function oneOf<const V extends string | number>(values: readonly V[], o: { msg?: (v: unknown) => IssueText } = {}): OneOfNode<V> {
  const list = values.map((x) => JSON.stringify(x));
  return {
    tag: "oneof",
    values,
    check(v, p, e) {
      if (fnIssue(v, p, e) || (typeof v === "string" || typeof v === "number" ? (values as readonly unknown[]).includes(v) : false)) return;
      pushMessage(e, p, "literal", o.msg?.(v) ?? { problem: `expected ${list.join(", ")}, got ${show(v)}` }, `write ${list.length > 1 ? `${list.slice(0, -1).join(", ")} or ${list[list.length - 1]!}` : list[0]!}`);
    },
  };
}

export function unknown(): UnknownNode {
  return { tag: "unknown", check: (v, p, e) => void fnIssue(v, p, e) };
}

export function nil(): NilNode {
  return { tag: "nil", check: (v, p, e) => void (!fnIssue(v, p, e) && v !== null && push(e, p, "type", `expected null, got ${show(v)}`, "write null")) };
}

// ---- containers

export interface ArrOptions {
  /** When true, `partial()` maps the item to its partial (a list whose items are child-theme objects). Default false. */
  partialItems?: boolean;
  /** A child theme's list joins its parent's, each item once (any other list replaces it). Read by the merge alone. */
  union?: true;
  /** Fewer items than `n` is one issue at the list's path with `msg` (`join: []`). JSON Schema `minItems`. */
  minItems?: { n: number; msg: IssueText | ((length: number) => IssueText); /** `false`: a child theme's `partial()` drops the rule (an empty list replaces the parent's whole). */ inPartial?: false };
  /** More items than `n` is one issue at the list's path with `msg` (a light/dark pair has two). JSON Schema `maxItems`. */
  maxItems?: { n: number; msg: IssueText | ((length: number) => IssueText) };
  /** Two equal items (strings or numbers) are an issue at the later item, with this text (JSON Schema `uniqueItems`). */
  unique?: (item: unknown, index: number, first: number, earlier: unknown) => IssueText;
  /** The key two items are equal by (default: the item itself): `kebab` makes `aB` and `a-b` one, and `unique` is told which. */
  uniqueBy?: (item: unknown) => string;
  /** The fix for a value that is not a list (a string written for a one-item list). */
  typeHint?: (v: unknown) => string | undefined;
}
export function arr<N extends AnyNode>(item: N, o: ArrOptions = {}): ArrNode<Infer<N>> {
  const node: ArrNode<Infer<N>> = {
    tag: "arr",
    item,
    opts: o,
    check(v, p, e) {
      if (fnIssue(v, p, e)) return;
      if (!Array.isArray(v)) return push(e, p, "type", `expected a list, got ${show(v)}`, o.typeHint?.(v) ?? "write a list");
      if (o.minItems && v.length < o.minItems.n) pushMessage(e, p, "missing", typeof o.minItems.msg === "function" ? o.minItems.msg(v.length) : o.minItems.msg, "add an item");
      if (o.maxItems && v.length > o.maxItems.n) pushMessage(e, p, "type", typeof o.maxItems.msg === "function" ? o.maxItems.msg(v.length) : o.maxItems.msg, "remove an item");
      for (let i = 0; i < v.length; i++) {
        if (!(i in v)) push(e, [...p, i], "type", "expected a value, got nothing", "write a value or remove it");
        else {
          const before = e.length;
          item.check(v[i], [...p, i], e);
          const by = o.uniqueBy ?? ((x: unknown) => x);
          const first = o.unique && e.length === before ? v.findIndex((x) => by(x) === by(v[i])) : i;
          if (o.unique && first < i) pushMessage(e, [...p, i], "clash", o.unique(v[i], i, first, v[first]), "remove it", [[...p, first]]);
        }
      }
    },
    // Items keep their full form unless `partialItems` (keyed-list merges, A0002.10, come with the grammar).
    partial: () => {
      const { minItems, ...rest } = o;
      const kept: ArrOptions = minItems && minItems.inPartial !== false ? o : rest;
      return o.partialItems ? (arr(item.partial?.() ?? item, kept) as ArrNode<Infer<N>>) : kept === o ? node : (arr(item, kept) as ArrNode<Infer<N>>);
    },
  };
  return node;
}

const isProp = (x: AnyNode | AnyProp): x is AnyProp => !("check" in x);
/** An optional key. Wrapping a Prop sets its optionality (the outer wrapper wins). */
export function opt<N extends AnyNode>(x: N): Prop<N, true, false>;
export function opt<N extends AnyNode, O extends boolean, TO extends boolean>(x: Prop<N, O, TO>): Prop<N, true, TO>;
export function opt(x: AnyNode | AnyProp): AnyProp {
  return isProp(x) ? { ...x, optional: true } : { node: x, optional: true };
}
/** A required key: `missingHint` is the fix text when it is missing; `tsOptional` is kept as data for the type builder. */
export function req<N extends AnyNode>(x: N, missingHint: string | undefined, o: { tsOptional: true; missingEdit?: { value: unknown } }): Prop<N, false, true>;
export function req<N extends AnyNode>(x: N, missingHint?: string, o?: { tsOptional?: false; missingEdit?: { value: unknown } }): Prop<N, false, false>;
export function req<N extends AnyNode, O extends boolean, TO extends boolean>(x: Prop<N, O, TO>, missingHint?: string, o?: { tsOptional?: undefined; missingEdit?: { value: unknown } }): Prop<N, false, TO>;
export function req(x: AnyNode | AnyProp, missingHint?: string, o: { tsOptional?: boolean; missingEdit?: { value: unknown } } = {}): AnyProp {
  const base: AnyProp = isProp(x) ? x : { node: x, optional: false };
  return { node: base.node, optional: false, missingHint: missingHint ?? base.missingHint, tsOptional: o.tsOptional ?? base.tsOptional, ...((o.missingEdit ?? base.missingEdit) && { missingEdit: (o.missingEdit ?? base.missingEdit)! }) };
}
const toProp = (x: AnyNode | AnyProp): AnyProp => (isProp(x) ? x : { node: x, optional: false });

/**
 * A rule across keys. `reads` names the keys it reads: it runs when those keys checked clean, even if another key has an
 * issue (a ladder's label range is reported beside a bad pin). A plain function reads every key: it runs only when
 * the whole object checked clean.
 */
export interface RefineRule {
  reads: readonly string[];
  rule: (v: Record<string, unknown>) => readonly RefineIssue[];
}
export type Refine = ((v: Record<string, unknown>) => readonly RefineIssue[]) | RefineRule | readonly RefineRule[];

export interface ObjOptions<V extends AnyNode = AnyNode> {
  /** Keys outside `props`: a key node (checked first; the value is skipped when it fails) and a value node. */
  rest?: {
    key: AnyNode;
    value: V;
    /** Grammar keys a rest key may be mistaken for (`true`: this object's own props keys). A near one gets a `near-key` issue. */
    near?: readonly string[] | true;
    /** Whether a value written under a near key's look-alike has the form that key takes: a number is not a scale object. A `false` leaves the warning out (default: true). */
    nearFits?: (near: string, value: unknown) => boolean;
    /** The near-key warning's problem and fix (`<near>` is the grammar key). Default: a child token named like a grammar key. */
    nearMsg?: { problem: string; fix: string };
  };
  /** The key of this token node's colour-like seed (`ladder`): a bare value over it re-seeds instead of setting `base`. Set by the slot. */
  seed?: string;
  /** The key of the seed's settings object that holds the parent's first seed when a child or a brand re-seeds the token: data for the kind's generator, which reads where the seed sat. Set by the slot with `seed`. */
  seedKeep?: string;
  /** More data a merge writes beside `seedKeep` (see `TokenOptions.seedKeepWith`). */
  seedKeepWith?: (parentSettings: unknown, parentSeed: string) => Readonly<Record<string, unknown>> | undefined;
  /** Keys a merge writes that the author does not: read when the theme is merged or loaded, `shape.unknown-key` in the author's own file (the check's `authored`), and left out of the published schema and types. The seed settings object lists the `seedKeep` key. */
  internal?: readonly string[];
  /** A bare value written over this object in a child theme is the value of this key, so the rest of the parent's object stays (a scale: `scale: 1.25` sets `ratio`). */
  shorthand?: string;
  /** A bare value written over this object (the parent's data is given) in a child theme or a brand is an error with the text returned (its `code` names the merge code): a factor map has no key a bare ratio could set, and replacing the map would drop its steps. */
  refuseShorthand?: (parent: unknown) => IssueText | undefined;
  /** A map whose absence means something else than an empty map (`breakpoints`, `modes`, `containers`: the implied set returns): a merge keeps it empty and reports, never deletes it. */
  absenceMeans?: true;
  /** Keys this object does not have, said once at the object (the keys and the value): a message, or undefined for the usual message per key. */
  unknownOnce?: (keys: readonly string[], value: Record<string, unknown>) => IssueText | undefined;
  /** A child's object of this form over a parent's object of another form of the same choice (`{ at }` over a factor map): the parent as this form, or undefined when the child does not change only what both forms share. */
  liftFrom?: (parent: Record<string, unknown>, child: Record<string, unknown>) => Record<string, unknown> | undefined;
  /** "unknown key in <where>". */
  where?: string;
  /** Describes the object in "expected …". Default "an object". */
  what?: string;
  typeHint?: (v: unknown) => string | undefined;
  /** Keys that stay required in `partial()`. */
  keep?: readonly string[];
  /** Keys the TS type writes optional while the data requires them (an imported parent object's `format`). */
  tsOptionalKeys?: readonly string[];
  /** Keys that are required in the TS type of `partial()` only (the data and the JSON Schema keep them optional). */
  tsKeep?: readonly string[];
  /** `false`: a map entry may not be `null` in `partial()`. */
  mapNull?: boolean;
  /** One issue at the object's own path replaces the per-key "missing" issues (they stay in the schema as required keys). */
  missingAt?: IssueText;
  /** Among rest keys, two with the same kebab form are an error (`clash`). */
  kebabUnique?: true;
  /** 0.1 spellings: a key present in the data is a `retired` issue with its text (`<v>` in the fix is the key's string value). */
  retired?: Readonly<Record<string, IssueText>>;
  /**
   * Keys this position does not take, each with its own text (`depth` outside a `nests: true` component): a key present
   * is an `unknown-key` issue (or the text's code) and the check goes on. Emitted as `?: never` / `not: {}`, as `retired`.
   */
  deny?: Readonly<Record<string, IssueText>>;
  /** Of the `deny` keys, those the TS type writes as `?: never` (default: all). The others are runtime messages only, so completion doesn't offer them. */
  tsDeny?: readonly string[];
  /** TS only: a named prop that is a group holding itself (a group of mixins) joins the index type with the rest child's keys written `never`, so its index signature is not a contextual type for every key of every child (the editor checks the file slower). */
  tsRestNever?: true;
  /** A key outside `props` (no `rest`, no `deny`): its own text when this returns one, else the plain unknown-key issue. */
  unknownMsg?: (key: string, value: unknown, path: Path, parent: Record<string, unknown>) => IssueText | undefined;
  /** Keys that exist only in `partial()` (child-theme grammar). */
  partialProps?: Record<string, AnyNode | AnyProp>;
  /** Fewer keys than `n` is one issue at the object's path with `msg` (`ladder: {}`). Kept in `partial()` unless `inPartial: false` (a child theme may write `{}`). */
  minProps?: { n: number; msg: IssueText; inPartial?: false; /** The check runs only when this key is present (a `when` entry holding only `if`, whose lack of `if` is its own issue). */ onlyWith?: string };
  /**
   * Data with keys, none of them in `props`, is one issue at the object's path from `msg` (its keys, its path) instead of
   * a missing/unknown issue per key (a group one level too deep). JSON Schema rejects it through the props it lacks.
   */
  allUnknown?: (keys: string[], path: Path) => IssueText;
  /** More keys than `n` is one issue at the object's path with `msg` (a harmony has one scheme). JSON Schema `maxProperties`; the types stay looser. Kept in `partial()`. */
  maxProps?: { n: number; msg: IssueText };
  /**
   * A rule across values that the shape can't state (a ladder's `curve` decides what its `labels` may be): not for a
   * count (`maxItems`, `maxProps`) or a fixed length (a tuple), which the schema and the types carry. A rule runs when
   * the keys it `reads` checked clean, so it reads well-typed data; returns issues (paths relative to the object).
   * Runtime-only: the JSON Schema and the types are looser. `partial()` drops it (a child theme is merged before it's read).
   */
  refine?: Refine;
  /** A prop whose form is not checked for this data: another rule names it (an option the named adapter doesn't take). Runtime-only. */
  skipForm?: (key: string, data: Record<string, unknown>) => boolean;
  /** A rule that `partial()` keeps (and adds to `refine`'s absence): it reads the child form's own keys (the markers). Runtime-only. */
  partialRefine?: Refine;
  /**
   * JSON Schema fragments the object also carries (`allOf`), for a rule the schema can state that the shape cannot: "base or ratio",
   * "a marker has company". The runtime check does not read them (its own rule says the same, with a message). Dropped by `partial()`.
   */
  jsonRules?: readonly Readonly<Record<string, unknown>>[];
  /** `jsonRules` for the child form: `partial()` keeps these instead. */
  partialJsonRules?: readonly Readonly<Record<string, unknown>>[];
}

/** A closed object. Missing required keys are reported first. An `undefined` value is an absent key. */
export function obj<P extends Record<string, AnyNode | AnyProp>, V extends AnyNode = never>(propsIn: P, o: ObjOptions<V> = {}): ObjNode<ObjType<P, V>> {
  return objImpl(propsIn, o) as ObjNode<ObjType<P, V>>;
}
/** The keys an object node (through its choices and definitions) accepts: for the "did you mean <key>.<child>" hint. */
function keysOf(n: AnyNode, seen: Set<AnyNode> = new Set()): ReadonlySet<string> {
  if (seen.has(n)) return new Set();
  seen.add(n);
  if (n.tag === "obj") return new Set(Object.keys(n.props).filter((k) => !k.startsWith("$")));
  if (n.tag === "def") return keysOf(n.get(), seen);
  if (n.tag === "choice") return new Set(n.cases.flatMap(([, c]) => [...keysOf(c, seen)]));
  return new Set();
}
/** A written value, short, for a fix line: strings quoted, objects and long values as "…". */
const shortValue = (x: unknown): string => typeof x === "string" ? JSON.stringify(x).slice(0, 40) : typeof x === "number" || typeof x === "boolean" ? String(x) : "…";
/** The grammar keys a rest key is checked against for the near-key warning: those of 4 or more characters. */
export function nearKeysOf(n: ObjNode): readonly string[] {
  const near = n.opts.rest?.near === true ? Object.keys(n.props) : (n.opts.rest?.near ?? []);
  return near.filter((k) => k.length >= 4);
}
function objImpl(propsIn: Record<string, AnyNode | AnyProp>, o: ObjOptions): ObjNode<unknown> {
  const props: Record<string, AnyProp> = Object.fromEntries(Object.entries(propsIn).map(([k, x]) => [k, toProp(x)]));
  const nearKeys = (o.rest?.near === true ? Object.keys(props) : o.rest?.near)?.filter((k) => k.length >= 4);
  return {
    tag: "obj",
    props,
    opts: o,
    check(v, p, e) {
      if (fnIssue(v, p, e)) return;
      if (!isPlain(v)) return push(e, p, "type", `expected ${o.what ?? "an object"}, got ${show(v)}`, o.typeHint?.(v) ?? `write ${o.what ?? "an object"}`);
      if (o.retired) {
        const hit = Object.keys(o.retired).filter((k) => has(v, k) && v[k] !== undefined);
        if (hit.length > 0) {
          for (const k of hit) {
            const m = o.retired[k]!;
            const x = v[k];
            pushMessage(e, [...p, k], "retired", { ...m, ...(m.fix && { fix: typeof x === "string" ? m.fix.replace("<v>", () => x) : m.fix.replace(': "<v>"', "") }) }, "rename it");
          }
          return;
        }
      }
      if (o.allUnknown) {
        const keys = Object.keys(v).filter((k) => v[k] !== undefined);
        if (keys.length > 0 && !keys.some((k) => has(props, k))) return pushMessage(e, p, "unknown-key", o.allUnknown(keys, p), "rename the keys");
      }
      if (o.minProps && (o.minProps.onlyWith === undefined || v[o.minProps.onlyWith] !== undefined) && Object.values(v).filter((x) => x !== undefined).length < o.minProps.n) pushMessage(e, p, "missing", o.minProps.msg, `add ${o.minProps.n === 1 ? "a key" : `${o.minProps.n} keys`}`);
      if (o.maxProps && Object.values(v).filter((x) => x !== undefined).length > o.maxProps.n) pushMessage(e, p, "type", o.maxProps.msg, "remove a key");
      const kebabs = new Map<string, string>();
      if (o.kebabUnique) for (const k of Object.keys(props)) kebabs.set(kebab(k), k);
      const lacking = Object.entries(props).filter(([k, pr]) => !pr.optional && (!has(v, k) || v[k] === undefined));
      if (o.missingAt && lacking.length > 0) pushMessage(e, p, "missing", o.missingAt, `add ${lacking.map(([k]) => `"${k}"`).join(", ")}`);
      else for (const [k, pr] of lacking) push(e, [...p, k], "missing", "missing", pr.missingHint ?? `add "${k}"`, undefined, pr.missingEdit && { edit: pr.missingEdit });
      const checked = e.length;
      const strays = o.unknownOnce ? Object.keys(v).filter((k) => v[k] !== undefined && !has(props, k) && !(o.deny && has(o.deny, k)) && !o.rest) : [];
      const once = strays.length > 0 ? o.unknownOnce!(strays, v) : undefined;
      if (once) pushMessage(e, p, "unknown-key", once, "remove them");
      for (const [k, x] of Object.entries(v)) {
        if (x === undefined) continue;
        if (once && strays.includes(k)) continue;
        if (o.internal?.includes(k) && (e as CheckSink).authored === true) push(e, [...p, k], "unknown-key", `unknown key${o.where ? ` in ${o.where}` : ""}`, INTERNAL_FIX);
        else if (has(props, k)) { if (!o.skipForm?.(k, v)) props[k]!.node.check(x, [...p, k], e); }
        else if (o.deny && has(o.deny, k)) pushMessage(e, [...p, k], "unknown-key", o.deny[k]!, "remove it");
        else if (o.rest) {
          const before = e.length;
          o.rest.key.check(k, [...p, k], e);
          if (e.length !== before) continue;
          const near = nearKeys && nearKey(k, nearKeys);
          if (o.kebabUnique) {
            const kb = kebab(k);
            const earlier = kebabs.get(kb);
            if (earlier === undefined) kebabs.set(kb, k);
            else pushMessage(e, [...p, k], "clash", clashText(k, earlier, kb), "rename one", [[...p, earlier]]);
          }
          if (near && (o.rest.nearFits?.(near, x) ?? true)) push(e, [...p, k], "near-key", o.rest.nearMsg?.problem ?? "a child token named like a grammar key", (o.rest.nearMsg?.fix ?? 'did you mean "<near>"?').replace("<near>", near));
          o.rest.value.check(x, [...p, k], e);
        } else if (o.unknownMsg?.(k, x, p, v)) {
          pushMessage(e, [...p, k], "unknown-key", o.unknownMsg(k, x, p, v)!, "remove it");
        } else if (k === "$new" || k === "$replace") {
          push(e, [...p, k], "unknown-key", `${k} is not a key of ${o.what ?? "this object"}`, MARKER_PLACES);
        } else {
          const near = nearest(k, Object.keys(props));
          // a key that belongs one level down (`typography.scale` for `typography.fontSize.scale`): name the one place it fits
          const kids = near ? [] : Object.keys(props).filter((q) => !q.startsWith("$")).map((q) => [q, keysOf(props[q]!.node)] as const);
          let owners = kids.filter(([, ks]) => ks.has(k)).map(([q]) => `${q}.${k}`);
          if (!owners.length) owners = kids.flatMap(([q, ks]) => { const m = nearest(k, [...ks]); return m ? [`${q}.${m}`] : []; });
          const [o1, c1] = owners.length === 1 ? owners[0]!.split(".") as [string, string] : ["", ""];
          const fix = near ? `did you mean "${near}"?`
            : owners.length === 1 ? `did you mean "${owners[0]}"? write ${o1}: { ${c1}: ${shortValue(x)} }`
            : owners.length > 1 && owners.length <= 4 ? `did you mean ${owners.map((w) => `"${w}"`).join(" or ")}? it is a key one level down`
            : o.where?.includes("(keys: ") ? "remove it, or rename it to one of the keys listed" : `allowed: ${Object.keys(props).join(", ")}`;
          push(e, [...p, k], "unknown-key", `unknown key${o.where ? ` in ${o.where}` : ""}`, fix);
        }
      }
      if (o.refine) {
        const rules: readonly RefineRule[] = typeof o.refine === "function" ? [{ reads: Object.keys(props), rule: o.refine }] : "rule" in o.refine ? [o.refine] : o.refine;
        const fresh = e.slice(checked);
        for (const r of rules) {
          const clean = typeof o.refine === "function" ? fresh.every((x) => x.kind === "near-key") : !fresh.some((x) => x.path.length > p.length && r.reads.includes(String(x.path[p.length])));
          if (clean) for (const i of r.rule(v)) pushMessage(e, [...p, ...(i.path ?? [])], i.kind ?? "type", i.text, "fix it");
        }
      }
    },
    /** Child theme: every key optional (`keep` stays required), parts partial, a map entry may be null. */
    partial() {
      const pp: Record<string, AnyProp> = {};
      for (const [k, pr] of Object.entries(props)) {
        const node = pr.node.partial ? pr.node.partial() : pr.node;
        pp[k] = { ...pr, node, optional: !o.keep?.includes(k), ...(o.tsKeep?.includes(k) && { tsRequired: true }) };
      }
      for (const [k, x] of Object.entries(o.partialProps ?? {})) pp[k] = toProp(x);
      const rest = o.rest && {
        ...o.rest,
        value: o.mapNull === false ? (o.rest.value.partial?.() ?? o.rest.value) : orNull(o.rest.value.partial?.() ?? o.rest.value),
      };
      const { partialProps: _dropped, minProps, refine: _refine, partialRefine, jsonRules: _json, partialJsonRules, deny, ...keepOpts } = o;
      // A key the partial takes as a prop (`$new`) is no longer denied.
      const denied = deny && Object.fromEntries(Object.entries(deny).filter(([k]) => !has(o.partialProps ?? {}, k)));
      const tsDeny = o.tsDeny?.filter((k) => !has(o.partialProps ?? {}, k));
      return objImpl(pp, { ...keepOpts, ...(denied && Object.keys(denied).length > 0 && { deny: denied }), ...(tsDeny && { tsDeny }), ...(minProps && minProps.inPartial !== false && { minProps }), ...(partialRefine && { refine: partialRefine }), ...(partialJsonRules && { jsonRules: partialJsonRules }), rest }) as ObjNode<PartialOf<unknown>>;
    },
  };
}

/** A map: any key the `key` node accepts, each value checked by `value`. It is an `obj` node (tag "obj"). */
export const rec = <V extends AnyNode>(key: AnyNode, value: V, o: Omit<ObjOptions, "rest"> = {}, near?: readonly string[] | true): ObjNode<Record<string, Infer<V>>> =>
  objImpl({}, { ...o, rest: { key, value, ...(near !== undefined && { near }) } }) as ObjNode<Record<string, Infer<V>>>;
const orNull = (n: AnyNode): ChoiceNode<unknown> => choice([[{ type: "null" }, nil()], [{ else: true }, n]]);

// ---- choice

export type TypeName = "string" | "number" | "boolean" | "object" | "array" | "null";
/** A branch test: a type, an object that has any of the keys, an object with a key of this form (keyframes offsets), or the fallback. */
export type Test = { type: TypeName } | { has: readonly string[]; /** The object has no other key (a form that is the key alone: `{ step }`). */ only?: true } | { hasKey: RegExp } | { else: true };
export type Case = readonly [Test, AnyNode];
export interface ChoiceOptions {
  /** What is expected, for "expected <expect>, got …" when no test holds. */
  expect?: string;
  /** The fix for a value no test holds; `path` is where it was written (a property's name, for a hint that names it). */
  /** `sink` is the check's issue list; the root's `hints` ride on it (`checkShape`), so a hint can use data of the composed grammar. */
  typeHint?: (v: unknown, path: Path, sink?: CheckSink) => string | undefined;
}

/** Whether a branch test holds for a value: the one rule `choice` and a merge both pick a branch by. */
export function testHolds(t: Test, v: unknown): boolean {
  if ("else" in t) return true;
  if ("has" in t) return isPlain(v) && t.has.some((k) => has(v, k)) && (!t.only || Object.keys(v).filter((k) => v[k] !== undefined).length === 1);
  if ("hasKey" in t) return isPlain(v) && Object.keys(v).some((k) => v[k] !== undefined && t.hasKey.test(k));
  switch (t.type) {
    case "object":
      return isPlain(v);
    case "array":
      return Array.isArray(v);
    case "null":
      return v === null;
    default:
      return typeof v === t.type;
  }
}

/**
 * An ordered table of [test, node]: the first test that holds names the branch. No test
 * holds: one issue with `expect`.
 */
export function choice<const C extends readonly Case[]>(cases: C, o: ChoiceOptions = {}): ChoiceNode<Infer<C[number][1]>> {
  return choiceImpl(cases, o) as ChoiceNode<Infer<C[number][1]>>;
}
function choiceImpl(cases: readonly Case[], o: ChoiceOptions): ChoiceNode<unknown> {
  return {
    tag: "choice",
    cases,
    opts: o,
    check(v, p, e) {
      if (fnIssue(v, p, e)) return;
      for (const [t, n] of cases) if (testHolds(t, v)) return n.check(v, p, e);
      push(e, p, "no-branch", `expected ${o.expect ?? "a valid value"}, got ${show(v)}`, o.typeHint?.(v, p, e) ?? `write ${o.expect ?? "a valid value"}`);
    },
    partial: () => choiceImpl(cases.map(([t, n]): Case => [t, n.partial?.() ?? n]), o) as ChoiceNode<PartialOf<unknown>>,
  };
}

// ---- def, atomic

/** A named definition: lazy (so definitions may recurse), checks through its node. `atomic`: its partial is itself. */
export function def<T = unknown>(name: string, make: () => SchemaNode<T>, o: { atomic?: boolean } = {}): DefNode<T> {
  let node: AnyNode | undefined;
  let part: DefNode<unknown> | undefined;
  const get = (): AnyNode => (node ??= make());
  const d: DefNode<T> = {
    tag: "def",
    name,
    get,
    ...(o.atomic && { atomic: true }),
    check: (v, p, e) => get().check(v, p, e),
    partial() {
      if (o.atomic) return d as unknown as DefNode<PartialOf<T>>;
      const g = get();
      if (!g.partial) return d as unknown as DefNode<PartialOf<T>>; // a leaf: its partial is itself, no second definition
      return (part ??= def(`${name}Partial`, () => get().partial!())) as DefNode<PartialOf<T>>;
    },
  };
  return d;
}

/** The token a generator's data sits on: its path and the generators the token writes (a harmony reads its source's ladder). */
export interface GeneratorFrom {
  path: string;
  generators: readonly { key: string; data: unknown }[];
}
/** The paths a generator makes (`colors.accent.500`), and the paths under which more may exist that the data alone does not say (a linear ladder with no labels). */
export interface GeneratedNames {
  paths: string[];
  open?: string[];
}
/**
 * A generator key's node says what it makes: `names(data, from)` the paths, and `hint` the shortest way to turn it on in a token (`ladder: true`),
 * which a reference to a step of a token without it is told. `hint` is absent for a generator whose children are not steps (a harmony's members are palettes).
 */
export interface Generates {
  names(data: unknown, from: GeneratorFrom): GeneratedNames;
  hint?: string;
}
/** Marks a generator key's node with what it makes (`Generates`). Returns a new node. */
export function generates<T extends AnyNode>(g: Generates, n: T): T {
  const p = n.partial;
  return { ...n, generates: g, ...(p && { partial: () => generates(g, p.call(n) as AnyNode) }) } as T;
}

/**
 * What a map of page-wide entries says when a child that shares the page with its parent replaces or removes one it inherits (the merge reports it;
 * the entry's name is the map key). `code` is a registered merge code.
 */
export interface PageWide {
  readonly code: Code;
  readonly problem: (verb: "replaces" | "removes", name: string) => string;
  readonly fix: (verb: "replaces" | "removes", name: string) => string;
  /** Whether two written entries are the same (default: the same data): a restatement in another written form is no change. */
  readonly same?: (a: unknown, b: unknown) => boolean;
}
/** Marks a map's entries as page-wide (`PageWide`). Returns a new node. */
export function pageWide<T extends AnyNode>(w: PageWide, n: T): T {
  const p = n.partial;
  return { ...n, pageWide: w, ...(p && { partial: () => pageWide(w, p.call(n) as AnyNode) }) } as T;
}

/** Marks what a node's value names (`ReadKind`). Returns a new node. */
export function reads<T extends AnyNode>(kind: ReadKind, n: T): T {
  const p = n.partial; // the child form of a read node reads the same thing (a brand's table, a child's entry)
  return { ...n, reads: kind, ...(p && { partial: () => reads(kind, p.call(n) as AnyNode) }) } as T;
}

/** A node whose value is replaced whole in a merge: its partial is itself. Returns a new node. */
export function atomic<T extends AnyNode>(n: T): T {
  if (n.tag === "def") return def(n.name, () => n.get(), { atomic: true }) as T;
  const a: AnyNode = { ...n, atomic: true, partial: () => a } as AnyNode;
  return a as T;
}
