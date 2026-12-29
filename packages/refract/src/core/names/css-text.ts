// A token's literal value as CSS text, to tell whether a token and a catalogue keyword say the same thing (ADR 0007 decision 4: `borders.radius.full: 9999` and `rounded-full` are one class).
import type { Token } from "../model/types.js";

/** `9999px`, `0`, `1`, a keyword or opaque CSS as written; `undefined` for a value that is not a plain literal (a reference, a derivation, a colour the build maps). */
export const tokenCss = (t: Token): string | undefined => {
  const v = (t.computed ?? (t.value.kind === "literal" ? t.value.value : undefined)) as { kind: string; value?: unknown; unit?: string; text?: string } | undefined;
  if (v === undefined) return undefined;
  if (v.kind === "length" && typeof v.value === "number") return v.value === 0 ? "0" : `${v.value}${v.unit}`;
  if (v.kind === "css") return v.text;
  return v.kind === "number" || v.kind === "string" ? String(v.value) : undefined;
};
/** Path → CSS text, for the tokens that have one. */
export const tokenValues = (tokens: readonly Token[]): ReadonlyMap<string, string> =>
  new Map(tokens.flatMap((t) => { const c = tokenCss(t); return c === undefined ? [] : [[t.path, c] as const]; }));
