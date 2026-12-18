// The root token block (ADR 0007 decision 6, ADR 0010 decision 6): `@layer refract.tokens { :root { --<prefix>-<path>: …; } }`, every token at its defaults, in the model's path order. What a token prints as
// comes from `core.values()` and its `form` (ADR 0008 decision 3): a plain reference is `var()`, a structured value takes its fields' forms, a value core can't know is its expression, the rest is the resolved
// value. The number rule is the interface's: a length is kept in px and printed in its slot's unit (`entry.unit`, `model.context.rootSize`), a time is ms, a colour is `core.spell(…, "oklch")`.
import type { Core, EntryValue, ThemeModel, ValueEntry } from "@theme-registry/refract/adapter";
import { exprText, literalText, NoForm } from "./expression.js";
import type { Names } from "./expression.js";

const digits = (n: number): string => {
  const s = String(n);
  if (!/e/i.test(s)) return s === "-0" ? "0" : s;
  return n.toFixed(20).replace(/\.?0+$/, "");
};

/** The kinds whose value is a structured block this printer does not write yet: a token of one is left out and reported (`css.not-yet`). */
export class NotYet extends Error {}

/** A resolved value as CSS text: the value carries its unit (a length in its slot's unit, a time in ms), so this adds none. */
export function valueText(v: EntryValue, core: Core): string {
  const x = v as { kind: string; value?: unknown; unit?: string; text?: string };
  switch (x.kind) {
    case "color":
      return core.spell(v, "oklch");
    case "length":
    case "time":
      return `${digits(x.value as number)}${x.unit}`;
    case "number":
      return digits(x.value as number);
    case "string":
    case "easing":
      return x.value as string;
    case "css":
      return x.text as string;
    default:
      throw new NotYet(`a ${x.kind} value`);
  }
}

/** A shadow: `[inset] offsetX offsetY blur [spread] color` per layer, zero lengths bare, layers joined by `, ` (ADR 0008 decision 3). A field the entry calls an expression prints from the expression. */
function shadowText(e: ValueEntry, n: Names): string {
  const layers = (e.value as { value: readonly Record<string, EntryValue>[] }).value;
  const written = e.derivation?.kind === "struct" ? e.derivation.layers : [];
  const len = (f: EntryValue | undefined): string => {
    const x = f as { kind: string; value: number; unit?: string } | undefined;
    if (x === undefined || x.value === 0) return "0";
    return x.kind === "length" ? valueText(f!, n.core) : `${digits(x.value)}px`;
  };
  return layers
    .map((layer, i) => {
      const own = written[i] ?? {};
      const field = (name: string): string => (e.fields?.[name] === "expression" && own[name] !== undefined ? exprText(own[name]!, n) : name === "color" ? n.core.spell(layer[name]!, "oklch") : len(layer[name]));
      const inset = (layer["inset"] as { value?: unknown } | undefined)?.value === true ? "inset " : "";
      const spread = layer["spread"] !== undefined && ((layer["spread"] as { value: number }).value !== 0 || own["spread"]?.kind === "ref") ? ` ${field("spread")}` : "";
      return `${inset}${field("offsetX")} ${field("offsetY")} ${field("blur")}${spread} ${field("color")}`;
    })
    .join(", ");
}

/** What one token's declaration holds: exactly what the entry's `print` says (Q744): the derivation's CSS for an expression, the value for a resolved one. */
export function declarationValue(e: ValueEntry, n: Names): string {
  const unit = (e.value as { unit?: string } | undefined)?.unit;
  const at: Names = { ...n, ...(unit !== undefined && { unit }) };
  if (e.value === undefined || (e.print === "expression" && e.derivation !== undefined && e.derivation.kind !== "struct")) {
    if (e.derivation === undefined) throw new NoForm("a value core can't know has no expression");
    return exprText(e.derivation, at);
  }
  if (e.value.kind === "shadow") return shadowText(e, at);
  return valueText(e.value, n.core);
}

export interface Block {
  text: string;
  /** Tokens left out, each with why. */
  notYet: { entry: ValueEntry; why: string; noForm: boolean }[];
}

/** The `refract.tokens` layer. Only the two typed errors (`NotYet`, `NoForm`) leave a token out; anything else is a bug and fails the instance. */
export function tokenBlock(model: ThemeModel, core: Core, prefix: string, rootSize: number): Block {
  const n: Names = { core, prefix, rootSize };
  const lines: string[] = [];
  const notYet: Block["notYet"] = [];
  for (const e of core.values(model)) {
    try {
      lines.push(`    ${core.variableName(e.path, { prefix })}: ${declarationValue(e, n)};`);
    } catch (err) {
      if (err instanceof NotYet || err instanceof NoForm) notYet.push({ entry: e, why: err.message, noForm: err instanceof NoForm });
      else throw err;
    }
  }
  return { text: `@layer refract.tokens {\n  :root {\n${lines.join("\n")}\n  }\n}\n`, notYet };
}

export { literalText };
