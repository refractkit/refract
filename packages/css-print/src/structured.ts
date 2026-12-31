// The structured kinds the token printer wrote nothing for until step 165 (ADR 0008 decision 3): transition, animation and gradient print as the CSS shorthand their value holds (`opacity 120ms ease`,
// `fade-in 200ms ease`, `linear-gradient(135deg, …)`), a field that is a reference as `var()` (the keyframes name of an animation as the name, `df-fade-in`), and a keyframes token as an `@keyframes` block.
// Read from the entry's expression (its fields' forms are `entry.fields`, core's choice) and its resolved value; nothing here derives a value.
import type { Expr, ValueEntry } from "@refractkit/core/adapter";
import { keyframesName, kebab } from "@refractkit/core/adapter";
import { exprText, literalText, NoForm } from "./expression.js";
import type { Names } from "./expression.js";
import { declarationLine, pretty, printedDeclaration } from "./emit.js";
import type { Emit, PrintedDeclaration } from "./emit.js";

type Fields = Readonly<Record<string, Expr>>;
const digits = (n: number): string => String(Math.round(n * 1e4) / 1e4 || n);

/** A resolved value as an expression: a literal, or a struct of its layers (the nested kinds, a gradient's stops). */
function toExpr(v: unknown): Expr {
  const x = v as { kind?: string; value?: unknown };
  if (Array.isArray(x.value) && x.value.every((l) => typeof l === "object" && l !== null && !("kind" in l)) && x.kind !== "list")
    return { kind: "struct", valueKind: x.kind ?? "", layers: x.value.map((l) => Object.fromEntries(Object.entries(l as object).map(([k, f]) => [k, toExpr(f)]))) } as Expr;
  return { kind: "literal", value: v } as Expr;
}
/** The layers of a structured entry (`"none"` when it is that): its expression when it has one, else the resolved value. */
function layersOf(e: ValueEntry): readonly Fields[] | "none" {
  const d = e.derivation;
  if (d !== undefined && d.kind === "struct") return d.layers as readonly Fields[];
  const v = e.value as { kind?: string; value?: unknown } | undefined;
  if (v === undefined) throw new NoForm(`a ${e.kind} value core cannot know has no CSS text`);
  if (v.value === "none" || (v as { text?: string }).text === "none") return "none";
  const s = toExpr(v);
  if (s.kind !== "struct") throw new NoForm(`a ${e.kind} value that is not a list of layers`);
  return s.layers as readonly Fields[];
}
/** The resolved layers of the entry (parallel to `layersOf`), for the fields core says print resolved. */
const resolvedLayers = (e: ValueEntry): readonly Fields[] => {
  const s = e.value === undefined ? undefined : toExpr(e.value);
  return s?.kind === "struct" ? (s.layers as readonly Fields[]) : [];
};

/** One field as text: a literal by its value printer, anything else as an expression; a field core prints resolved (a folding derivation) reads the resolved layer's. */
function text(e: ValueEntry, n: Names, i: number, name: string, f: Expr | undefined): string | undefined {
  if (f === undefined) return undefined;
  const resolved = e.fields?.[name] === "resolved" ? resolvedLayers(e)[i]?.[name] : undefined;
  const x = resolved ?? f;
  if (x.kind === "literal") return literalText(x.value as never, n);
  return exprText(x, n);
}
const time = (e: ValueEntry, n: Names, i: number, name: string, f: Expr | undefined): string | undefined => {
  // a time literal prints as its ms whatever the per-name flag says (it is one flag for every layer: a ref layer beside it makes the name "expression"): a string time (`"0.3s"`) is read from the resolved layer
  if (f?.kind === "literal") {
    const own = f.value as { kind: string; value?: unknown };
    const r = resolvedLayers(e)[i]?.[name];
    const x = own.kind === "number" ? own : r?.kind === "literal" ? (r.value as { kind: string; value?: unknown }) : undefined;
    if (x?.kind === "number" && typeof x.value === "number") return `${digits(x.value)}ms`;
  }
  return text(e, n, i, name, f);
};
const plain = (f: Expr | undefined): unknown => {
  const v = f?.kind === "literal" ? (f.value as { value?: unknown; text?: string }) : undefined;
  return v?.text ?? v?.value;
};
/** A property in CSS's own spelling: `boxShadow` is `box-shadow`, `WebkitMask` is `-webkit-mask`, a `--custom` property as written. */
const cssName = (name: string): string => (name.startsWith("--") ? name : /^(Webkit|Moz|O|ms)[A-Z]/.test(name) ? `-${kebab(name)}` : kebab(name));

/** A transition: `property duration timing-function delay` per property, joined with `, `. */
function transition(e: ValueEntry, n: Names): string {
  const layers = layersOf(e);
  if (layers === "none") return "none";
  return layers
    .flatMap((l, i) => {
      const p = plain(l["property"]);
      const names = l["property"] === undefined ? [undefined] : Array.isArray(p) ? (p as string[]).map(cssName) : typeof p === "string" ? [cssName(p)] : [text(e, n, i, "property", l["property"])];
      return names.map((name) => [name, time(e, n, i, "duration", l["duration"]), text(e, n, i, "timingFunction", l["timingFunction"]), time(e, n, i, "delay", l["delay"])].filter((x) => x !== undefined).join(" "));
    })
    .join(", ");
}

/** The name an animation or an `animation-name` reads: a reference to a keyframes token (or a written name) as `<prefix>-<name>`. */
export function keyframesRef(f: Expr, n: Names): string | undefined {
  if (f.kind === "ref" && n.nameForm?.has(f.path)) return keyframesName(n.nameForm.get(f.path)!.split(".").slice(2).join("-"), { prefix: n.prefix });
  const v = plain(f);
  return typeof v === "string" ? keyframesName(v, { prefix: n.prefix }) : undefined;
}

/** An animation: `duration timing-function delay name iteration-count direction fill-mode play-state`; a delay with no duration prints `0ms` first. */
function animation(e: ValueEntry, n: Names): string {
  const layers = layersOf(e);
  if (layers === "none") return "none";
  if (layers.length !== 1) throw new NoForm("an animation is one layer");
  const l = layers[0]!;
  const name = l["keyframes"] === undefined ? undefined : (keyframesRef(l["keyframes"], n) ?? text(e, n, 0, "keyframes", l["keyframes"]));
  const count = plain(l["iterationCount"]);
  // the extras golden's order: the times and the timing function, then the name (the shorthand reads its keyword parts in any order, the first time being the duration)
  return [
    l["duration"] !== undefined ? time(e, n, 0, "duration", l["duration"]) : l["delay"] !== undefined ? "0ms" : undefined,
    text(e, n, 0, "timingFunction", l["timingFunction"]),
    time(e, n, 0, "delay", l["delay"]),
    name,
    typeof count === "number" ? digits(count) : text(e, n, 0, "iterationCount", l["iterationCount"]),
    ...["direction", "fillMode", "playState"].map((k) => text(e, n, 0, k, l[k])),
  ]
    .filter((x) => x !== undefined)
    .join(" ");
}

const noForm = (what: string): never => {
  throw new NoForm(`${what} has no CSS form (the grammar takes a number)`);
};

/** A gradient: `linear-gradient(135deg, <stop>, …)`, `radial-gradient(circle at 50% 50%, …)`, `conic-gradient(from 90deg at 50% 50%, …)` per layer, joined with `, `. A stop is its colour and its position as a percentage. */
function gradient(e: ValueEntry, n: Names): string {
  const layers = layersOf(e);
  if (layers === "none") return "none";
  const resolved = resolvedLayers(e);
  return layers
    .map((l, i) => {
      const type = (plain(l["type"]) as string | undefined) ?? "linear";
      const angle = l["angle"] === undefined ? undefined : l["angle"].kind === "literal" ? `${digits(plain(l["angle"]) as number)}deg` : noForm("a gradient angle that is a reference");
      const centre = plain(l["position"]) as number[] | undefined;
      const at = centre === undefined ? undefined : `at ${centre.map((c) => `${digits(c)}%`).join(" ")}`;
      const shape = plain(l["shape"]) as string | undefined;
      const head = type === "linear" ? [angle] : type === "radial" ? [shape, at] : [angle === undefined ? undefined : `from ${angle}`, at];
      const written = l["stops"]?.kind === "struct" ? (l["stops"].layers as readonly Fields[]) : [];
      const theirs = resolved[i]?.["stops"]?.kind === "struct" ? ((resolved[i]!["stops"] as { layers: readonly Fields[] }).layers) : [];
      const stops = written.map((s, k) => {
        const c = s["color"]!;
        // a stop's colour that is a folding derivation prints resolved, as every colour field does outside a live tree (the entry's `fields.stops` says how the field is read)
        const colour = c.kind === "derive" && e.fields?.["stops"] === "resolved" && theirs[k]?.["color"] !== undefined ? theirs[k]!["color"]! : c;
        const col = colour.kind === "literal" ? literalText(colour.value as never, n) : exprText(colour, n);
        const p = s["position"];
        const pos = p === undefined ? undefined : p.kind === "literal" ? `${digits((plain(p) as number) * 100)}%` : noForm("a gradient stop position that is a reference");
        return pos === undefined ? col : `${col} ${pos}`;
      });
      const args = [...head.filter((x) => x !== undefined && x !== "").join(" ") === "" ? [] : [head.filter((x) => x !== undefined).join(" ")], ...stops];
      return `${type}-gradient(${args.join(", ")})`;
    })
    .join(", ");
}

/** The kinds this file prints, each by its own function (a table, not a branch on a name: no code outside a subsystem branches on a domain). */
const PRINTERS: Readonly<Record<string, (e: ValueEntry, n: Names) => string>> = { transition, animation, gradient };

/** The CSS text of a structured entry of one of the kinds this file prints; the typed error for any other. */
export function structuredText(e: ValueEntry, n: Names): string {
  const print = PRINTERS[e.kind];
  if (print === undefined) throw new NoForm(`a ${e.kind} value has no CSS form here`);
  return print(e, n);
}
export const STRUCTURED_KINDS: ReadonlySet<string> = new Set(Object.keys(PRINTERS));

/** A keyframes token as data: the printed name, and per offset (`0%`, `from`) its declarations. */
export interface KeyframesPiece {
  readonly name: string;
  readonly source: string;
  readonly stops: readonly { readonly selector: string; readonly declarations: readonly PrintedDeclaration[] }[];
}

/** A keyframes token's piece (the name is `<prefix>-<name>`): a declaration's property kebab-case, its value by the one value printer (a reference as `var()`). */
export function keyframesPiece(e: ValueEntry, n: Names): KeyframesPiece {
  const name = keyframesName(e.path.split(".").slice(2).join("-"), { prefix: n.prefix });
  const layers = layersOf(e);
  if (layers === "none") throw new NoForm("a keyframes token has frames");
  const stops = layers.map((l) => {
    const offset = plain(l["selector"]);
    const d = l["declarations"];
    const props = d?.kind === "struct" ? (d.layers[0] as Fields) : {};
    if (typeof offset !== "string") throw new NoForm("a keyframes offset that is not text");
    return { selector: offset, declarations: Object.entries(props).map(([p, v]) => printedDeclaration(cssName(p), v.kind === "literal" ? literalText(v.value as never, n) : exprText(v, n))) };
  });
  return { name, source: e.source, stops };
}

/** The `@keyframes` block of a piece at `depth`, one block per offset; `value` is what is written for a declaration's value. */
export function printKeyframes(k: KeyframesPiece, depth: number, out: Emit = pretty, value?: (value: string, declaration: PrintedDeclaration) => string): string {
  return out.at(`@keyframes ${k.name}`, k.stops.map((s) => out.rule(s.selector, s.declarations.map((d) => declarationLine(d, value?.(d.value, d))), depth + 1)), depth);
}

/** A keyframes token as an `@keyframes` block at `depth`. */
export function keyframesBlock(e: ValueEntry, n: Names, depth: number, out: Emit = pretty): string {
  return printKeyframes(keyframesPiece(e, n), depth, out);
}
