// Printing-side helpers for CSS-family printers (ADR 0008 d3: a kind describes its value neutrally, the printer spells it). A property as the theme wrote it (camelCase)
// becomes CSS's, and a number in a declaration gets its unit by the property (step 72 section 5). Not part of core: no kind or subsystem imports this. No entry re-exports it yet: `printCssNumber` sits in core/kinds.ts beside the grammar, which the adapter entry must not pull in (size); the CSS printer (M1.T4) settles where it goes.
import { printCssNumber } from "./core/kinds.js";
import type { PrintSettings } from "./core/kinds.js";
import type { Expr } from "./core/model/types.js";

/** `backgroundColor` → `background-color`; `WebkitMask` → `-webkit-mask`; `msTransform` → `-ms-transform`. */
export function cssPropertyName(camel: string): string {
  const dashed = camel.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  return /^(Webkit|Moz|O)[A-Z]/.test(camel) || /^ms[A-Z]/.test(camel) ? `-${dashed.replace(/^-/, "")}` : dashed;
}

/** The expression a declaration's value prints as: a literal number by the property's unit rule, other literal text as written, a reference or a join as itself. */
export function cssDeclarationValue(property: string, e: Expr, s: PrintSettings = {}): Expr {
  if (e.kind !== "literal") return e;
  const v = e.value as { kind: string; value?: unknown; text?: string };
  const n = v.kind === "number" ? v.value : undefined;
  if (typeof n === "number") return { kind: "literal", value: { kind: "css", text: printCssNumber(property, n, s) } };
  const t = v.kind === "css" ? v.text : typeof v.value === "string" ? v.value : undefined;
  return t === undefined ? e : { kind: "literal", value: { kind: "css", text: t } };
}
