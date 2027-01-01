// A neutral expression printed as CSS (ADR 0008 decision 3: the expression form for a CSS-printing output; ADR 0010 decision 1: references are `var(--…)`). Used for a token whose value core can't know
// (over `{ external }`, `{ var }` or a keyword colour) and for an expression-form field of a structured value. A function with no CSS form here throws, and the printer reports the token.
import type { Core, Expr, TypedValue } from "@refractkit/core/adapter";
import { digits, fluidText, rounded } from "./fluid.js";

export interface Names {
  core: Core;
  prefix: string;
  /** The parent theme's variable prefix (`context.external.prefix`), for an `{ external: "colors.surface" }` path; absent when the theme sets none (core reports it as `value.external-no-prefix`). */
  externalPrefix?: string;
  /** The root font size (px), to write a rem length. */
  rootSize: number;
  /** The slot's unit of the token being printed, when it has one (`rem`): a round step and a bare length are written in it. */
  unit?: string;
  /** The unit of the token a scale step hangs under (`px`, `rem`), for a step whose own value is a bare number. */
  seedUnit?: (path: string) => string | undefined;
  /** The tokens of the `name` reference form (keyframes), each with the path whose name it prints (an alias of a keyframes token: the one it aliases): a reference prints that name (`df-fade-in`), not `var()`. */
  nameForm?: ReadonlyMap<string, string>;
  /** The instance's `readable` option (never with `minify`): a rule's declarations that are expressions are followed by a comment with the value they resolve to. */
  readable?: boolean;
  /** The token being printed is a time: a literal part of a `join` written in seconds is converted to ms. */
  time?: boolean;
}

/** A function or expression this printer has no CSS form for: the token is reported by name (`css.no-form`), the build goes on. */
export class NoForm extends Error {}

/** A literal as CSS text, by the one value printer: a colour as `oklch()`, a length in the slot's unit (a px length in a rem slot converts by the root size), a time in ms, text as written. */
export function literalText(v: TypedValue, n?: Names): string {
  const x = v as { kind: string; value?: unknown; unit?: string; text?: string };
  if (x.kind === "css") return x.text as string;
  if (x.kind === "color" || x.kind === "colour") {
    if (n !== undefined && typeof x.value === "object") return n.core.spell(v as never, "oklch");
    if (typeof x.value === "string") return x.value;
  }
  if (x.kind === "length" && n !== undefined && (v as { fluid?: unknown }).fluid !== undefined) return fluidText(v as never, n.rootSize);
  if (x.kind === "length") return n?.unit === "rem" && x.unit === "px" && (x as { from?: string }).from !== "literal" ? `${rounded((x.value as number) / n.rootSize)}rem` : `${digits(x.value as number)}${x.unit ?? "px"}`;
  if (x.kind === "number") return digits(x.value as number);
  if (typeof x.value === "string") return x.value;
  throw new NoForm(`a ${x.kind} literal has no CSS text here`);
}

/** Every time written in seconds in a text, in ms (`0.2s, 150ms` is `200ms, 150ms`). */
const literalOf = (x: Expr): string | undefined => {
  const v = (x as { value: { text?: unknown; value?: unknown } }).value;
  return typeof v.text === "string" ? v.text : typeof v.value === "string" ? v.value : undefined;
};
const msText = (t: string): string => t.replace(/(-?(?:\d+\.?\d*|\.\d+))(ms|s)(?![\w-])/g, (m, num: string, u: string) => (u === "ms" ? m : `${digits(Math.round(Number(num) * 1e7) / 1e4)}ms`));

/** The expression as CSS. */
export function exprText(e: Expr, n: Names): string {
  const go = (x: Expr): string => exprText(x, n);
  switch (e.kind) {
    case "literal":
      return literalText(e.value, n);
    case "ref":
      if (n.nameForm?.has(e.path)) return n.core.keyframesName(n.nameForm.get(e.path)!.split(".").slice(2).join("-"), { prefix: n.prefix });
      return `var(${n.core.variableName(e.path, { prefix: n.prefix })})`;
    case "external":
      // a written variable (`--x`) prints as written; a path prints under the parent's prefix, named as every variable is
      if (e.name.startsWith("--")) return `var(${e.name})`;
      if (n.externalPrefix === undefined) throw new NoForm(`{ external: ${JSON.stringify(e.name)} } has no parent prefix to name its variable`);
      return `var(${n.core.variableName(e.name, { prefix: n.externalPrefix })})`;
    case "var":
      return `var(${e.name}${e.fallback ? `, ${go(e.fallback)}` : ""})`;
    case "local": {
      // a component variable (`components.card.pad`) or a mixin's (`components.mixins.solid.pad`), named as `vars` print (ADR 0004 decision 3)
      const p = e.path.split(".");
      return p[1] === "mixins" ? `var(${n.core.mixinVarName(p[2]!, p.slice(3).join("."), { prefix: n.prefix })})` : `var(${n.core.componentVarName(p[1]!, p.slice(2).join("."), { prefix: n.prefix })})`;
    }
    case "fluid": {
      // a live tree: both ends are numbers of px the page can change, so the line is worked out from them: how far the width is between `from` and `to`, as a length of 0 to 1px, times what it grows by
      const bare = { ...n, unit: undefined };
      const [small, large] = [exprText(e.small, bare as Names), exprText(e.large, bare as Names)];
      const rem = n.unit === "rem";
      const len = (px: number): string => (rem ? `${digits(px / n.rootSize)}rem` : `${digits(px)}px`);
      return `calc(${small}${rem ? ` / ${digits(n.rootSize)} * 1rem` : " * 1px"} + (${large} - ${small}) * clamp(${len(0)}, (100${e.follow === undefined ? "vw" : "cqi"} - ${len(e.from)}) / ${digits(e.to - e.from)}, ${len(1)}))`;
    }
    case "derive": {
      const a = e.args.map(go);
      switch (e.fn) {
        case "add":
          return `calc(${a.join(" + ")})`;
        case "multiply":
          return `calc(${a.join(" * ")})`;
        case "pow":
          return `pow(${a.join(", ")})`;
        case "round": {
          // a rounded scale step reads the scale's unitless `px` seed (A0010.6, `pxSeedName`): its result is a bare number, so it gets its slot's unit back (ADR 0002 decision 9, Q833): a rem slot `calc(round(…) / rootSize * 1rem)`, a px slot `calc(round(…) * 1px)`; a unitless kind stays bare
          const readsPx = (x: Expr): boolean => (x.kind === "ref" ? x.path.endsWith(".px") : x.kind === "derive" && x.args.some(readsPx));
          const unitless = readsPx(e.args[0]!);
          if (unitless && (n.unit === "rem" || n.unit === "px")) {
            const bare = `round(${a[0]}, ${a[1] ?? "1"})`;
            return n.unit === "rem" ? `calc(${bare} / ${digits(n.rootSize)} * 1rem)` : `calc(${bare} * 1px)`;
          }
          // the step keeps the operand's unit (a bare number would make `round(1.5rem, 0.0625)` invalid): the slot's unit, a px step converted by the root size
          const step = e.args[1];
          const lit = step?.kind === "literal" ? (step.value as { kind: string; value?: unknown }) : undefined;
          const num = lit !== undefined && typeof lit.value === "number" && lit.kind === "number" ? lit.value : undefined;
          const text = num === undefined ? (a[1] ?? "1") : n.unit === "rem" ? `${rounded(num / n.rootSize)}rem` : n.unit === "px" || n.unit === undefined ? digits(num) + (n.unit === "px" ? "px" : "") : `${digits(num)}${n.unit}`;
          return `round(${a[0]}, ${text})`;
        }
        case "join":
          // a time token's join reads its literal parts and converts them: `0.2s` is `200ms`; a reference stays `var()`
          return n.time === true ? e.args.map((x, i) => (x.kind === "literal" && literalOf(x) !== undefined ? msText(literalOf(x)!) : a[i])).join("") : a.join("");
        case "alpha":
          return `oklch(from ${a[0]} l c h / ${a[1]})`;
        case "adjust": {
          // ADR 0002: l is absolute (0 to 100), c multiplies, h adds
          const p = (e.params ?? {}) as Record<string, number>;
          const l = p["l"] === undefined ? "l" : `${digits(p["l"])}%`;
          const c = p["c"] === undefined ? "c" : `calc(c * ${digits(p["c"])})`;
          const h = p["h"] === undefined ? "h" : `calc(h + ${digits(p["h"])})`;
          return `oklch(from ${a[0]} ${l} ${c} ${h})`;
        }
        case "shift":
          if (a[1] === undefined) throw new NoForm("shift() has no amount to print");
        {
          // the amount is in points of lightness; a literal one prints as the fraction the browser adds (calc(l + 0.05)), anything else divides
          const amount = e.args[1];
          const lit = amount?.kind === "literal" ? (amount.value as { kind: string; value?: unknown }) : undefined;
          const fraction = lit?.kind === "number" && typeof lit.value === "number" ? digits(Math.round(lit.value * 1e4) / 1e6) : `${a[1]} / 100`;
          return `oklch(from ${a[0]} calc(l + ${fraction}) c h)`;
        }
        default:
          throw new NoForm(`the derivation ${e.fn}() has no CSS expression form here yet`);
      }
    }
    case "struct": {
      // a list in a declaration (`transition: ["color 1s", "opacity 2s"]`, `backgroundImage: [ref(…), "url(x.png)"]`): its layers, comma-joined
      const flat = e.layers.map((l) => l["value"]);
      if (flat.length > 0 && e.layers.every((l, i) => Object.keys(l).length === 1 && flat[i] !== undefined)) return flat.map((x) => go(x!)).join(", ");
      throw new NoForm(`a list of objects (a ${e.valueKind} value) has no CSS text in a declaration; write each layer as text or a reference`);
    }
    default:
      throw new NoForm(`a ${(e as { kind: string }).kind} expression has no CSS text here`);
  }
}
