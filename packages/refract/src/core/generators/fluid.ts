// Fluid sizes (ADR 0002 decision 9, "Fluid sizes"; spec 218): what a `fluid` key says, completed: the range in px and the large end's parameters. The scale generator makes each
// step a `fluid` expression of two steps, the model's walk makes a reference with `fluid` one between two tokens, and the values stage reads both ends.
// A leaf: types, and the one reader of a written width.
import { isObj } from "../is-obj.js";
import { boundPx } from "../model/bound-px.js";
import type { Context, Expr, Token } from "../model/types.js";
import { ratioOf } from "./scale-ratios.js";

type Problem = { readonly problem: string; readonly fix: string };
type Written = Readonly<Record<string, unknown>>;
type Fluid = Extract<Expr, { kind: "fluid" }>;
/** The range of a fluid value, and what it follows when that is not the viewport. */
export type FluidRange = Pick<Fluid, "from" | "to" | "follow">;
/** A `fluid` key completed: its range, the large end's own fields, and the names of the breakpoints the range defaulted to. */
export interface FluidForm {
  readonly range: FluidRange;
  readonly base?: number;
  readonly ratio?: number;
  readonly defaulted: readonly string[];
}

/** A `fluid` written in a mode entry over the token's: field by field; `null` removes it. */
export const mergeFluid = (parent: unknown, data: unknown): Written | undefined => (data === null ? undefined : { ...(isObj(parent) && parent), ...(isObj(data) && data) });

/** The range and the large end a `fluid` names, or why it has none. */
export function fluidForm(data: Written, context: Pick<Context, "breakpoints" | "containers" | "rootSize">): FluidForm | Problem {
  const defaulted: string[] = [];
  const container = data["follow"] === "container";
  const edge = (key: "from" | "to"): number | Problem => {
    const v = data[key];
    if (typeof v === "number") return v;
    if (typeof v !== "string") {
      const b = context.breakpoints[key === "from" ? 0 : context.breakpoints.length - 1];
      if (container) return { problem: 'follow: "container" needs both from and to', fix: 'write the range in px or container sizes (from: "@card/sm", to: "@card/lg")' };
      if (b === undefined) return { problem: `the range has no ${key}, and the theme has no breakpoint to take it from`, fix: `write ${key} as a width (${key}: ${key === "from" ? 320 : 1280}), or declare breakpoints` };
      defaulted.push(`${key} is ${JSON.stringify(b.name)}, ${b.px}px`);
      return b.px;
    }
    if (v.startsWith("@")) {
      const [name, size] = v.slice(1).split("/") as [string, string];
      const c = context.containers.find((x) => x.name === name);
      const s = c?.sizes[size];
      if (s === undefined) return c === undefined ? { problem: `${key} names the container ${JSON.stringify(name)}, which the theme does not declare`, fix: `declare it under containers, or write px` } : { problem: `the container ${JSON.stringify(name)} has no size ${JSON.stringify(size)}`, fix: `use one of ${Object.keys(c.sizes).join(", ")}, or write px` };
      return s.unit === "px" ? s.value : s.value * context.rootSize;
    }
    return boundPx(v, context) ?? { problem: `${key} is ${JSON.stringify(v)}, which is no breakpoint of the theme`, fix: `use one of ${context.breakpoints.map((b) => b.name).join(", ") || "the breakpoints you declare"}, or a width (480, "40rem")` };
  };
  const from = edge("from");
  const to = edge("to");
  if (typeof from !== "number") return from;
  if (typeof to !== "number") return to;
  if (from >= to) {
    const runs = `the range runs from ${from}px to ${to}px`;
    if (defaulted.length === 0) return { problem: `${runs}: from has to be the smaller width`, fix: "write the range from the smaller width to the larger" };
    const key = data["from"] === undefined ? "from" : "to";
    const why = defaulted.length === 2 ? "the theme has one breakpoint" : `${key} is not written, so it is the theme's ${key === "from" ? "first" : "last"} breakpoint`;
    const example = key === "from" ? `from as a smaller width (from: ${to > 320 ? 320 : Math.round(to / 2)})` : `to as a larger width (to: ${from < 1280 ? 1280 : from * 2})`;
    return { problem: `${runs}: ${why}`, fix: `write ${example}, or declare another breakpoint` };
  }
  const ratio = ratioOf(data["ratio"]);
  return { range: { from, to, ...(container && { follow: "container" as const }) }, ...(typeof data["base"] === "number" && { base: data["base"] }), ...(ratio !== undefined && { ratio }), defaulted };
}

/** What a fluid length holds beside its small end. */
export interface FluidEnd extends FluidRange {
  readonly max: number;
}
interface Length {
  readonly kind: string;
  readonly value: unknown;
  readonly unit?: string;
  readonly fluid?: FluidEnd;
}
const tidy = (n: number): number => +n.toFixed(6);
/** A length in px: at its large end, or as written (the small one). */
const px = (v: Length, large: boolean, root: number): number | undefined => {
  const factor = v.kind === "number" || v.unit === "px" ? 1 : v.unit === "rem" ? root : undefined;
  return factor === undefined || typeof v.value !== "number" ? undefined : tidy(((large ? v.fluid?.max : undefined) ?? v.value) * factor);
};
/**
 * The value of a fluid expression in px: from the small side's small end to the large side's large one (Utopia's pairs), over the range the expression names, whatever the ranges of the two are; a plain
 * length when the ends are the same. `undefined` when one has no px.
 */
export function fluidValue(small: Length, large: Length, { from, to, follow }: FluidRange, root: number): Length | undefined {
  const [value, max] = [px(small, false, root), px(large, true, root)];
  return value === undefined || max === undefined ? undefined : { kind: "length", value, unit: "px", ...(max !== value && { fluid: { max, from, to, ...(follow && { follow }) } }) };
}

// ---- one token between two others, in a live tree

const refsIn = (e: Expr): string[] => (e.kind === "ref" ? [e.path] : e.kind === "derive" ? e.args.flatMap(refsIn) : e.kind === "fluid" ? [...refsIn(e.small), ...refsIn(e.large)] : []);

/**
 * A line between two lengths the browser works out needs them without a unit (CSS multiplies no two lengths), so an end that reads a live scale's step is rewritten as that step's own
 * expression, which grows from the scale's unitless tokens. Returns the tokens, and a message for an end that has no such form.
 */
export function liveEnds(tokens: readonly Token[], report: (path: string, problem: string, fix: string) => void): Token[] {
  const byPath = new Map(tokens.map((t) => [t.path, t] as const));
  const live = (p: string, depth = 0): boolean => {
    const t = byPath.get(p);
    return t !== undefined && depth < 32 && (t.live === true || [t.value, ...t.overrides.map((o) => o.value)].some((e) => refsIn(e).some((x) => live(x, depth + 1))));
  };
  /** The expression without its unit: a number of px. */
  const bare = (e: Expr, side: "small" | "large", depth = 0): Expr | undefined => {
    if (e.kind === "fluid") return bare(e[side], side, depth);
    if (e.kind === "literal") return e.value.kind === "number" ? e : e.value.kind === "length" && (e.value as { unit: string }).unit === "px" ? { kind: "literal", value: { kind: "number", value: e.value.value as number } } : undefined;
    if (e.kind === "derive" && (e.fn === "multiply" || e.fn === "round")) {
      const first = bare(e.args[0]!, side, depth);
      return first && { ...e, args: [first, ...e.args.slice(1)] };
    }
    const t = e.kind === "ref" ? byPath.get(e.path) : undefined;
    if (t === undefined || t.kind === "number") return t && e;
    if (!live(t.path)) return undefined; // its number would be written into the line, where `retheme` does not reach it
    if (t.live === true && t.source === t.path) return byPath.has(`${t.path}.px`) ? { kind: "ref", path: `${t.path}.px` } : undefined;
    return t.overrides.length > 0 || depth > 32 ? undefined : bare(t.value, side, depth + 1);
  };
  const made = (t: Token, e: Expr, source: string): Expr => {
    if (e.kind !== "fluid" || t.source !== t.path || !refsIn(e).some((p) => live(p))) return e;
    const [small, large] = [bare(e.small, "small"), bare(e.large, "large")];
    if (small && large) return { ...e, small, large };
    const fixed = [e.small, e.large].flatMap(refsIn).map((p) => byPath.get(p)).find((x) => x !== undefined && x.kind !== "number" && !live(x.path));
    if (fixed !== undefined) report(source, `${t.path} runs between a size of a live scale and ${fixed.path}, which is not live: a seed set at runtime would move one end only`, `${fixed.source !== undefined && fixed.source !== fixed.path ? `add live: true to the scale of ${fixed.path}` : `point that end at a step of a live scale`}, or point both ends at sizes that are not live`);
    else report(source, `${t.path} runs between two sizes of a live tree, and an end is one only the browser can work out`, "point both ends at steps of a live scale that rounds (write precision on the scale), or remove live from the seed");
    return e;
  };
  return tokens.map((t) => ({ ...t, value: made(t, t.value, t.path), overrides: t.overrides.map((o) => ({ ...o, value: made(t, o.value, o.source) })) }));
}
