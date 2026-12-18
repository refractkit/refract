// The time kind (ADR 0008 d3, Q393; step 108a, 108b). A time is a number of milliseconds or a `ms`/`s` string. The token keeps what the theme wrote (Q685); `normalizeTime` turns `"0.2s"` into
// 200 ms for step 7 (M1.T3.S8), which runs it on seeds, literals and results, and a print converts the literal it reads. A duration is never negative (the grammar cannot see that); a delay may be.
// The easing kind has no check here: its form, the x range, `steps()` and `linear()` are the grammar's (`easingString`), and a `{ literal }` escape passes unchecked.
import { printNumber, printText } from "../../core/kinds.js";
import { isObj, problem } from "../../core/kinds-structured.js";
import type { KindProblem, KindCheckSettings } from "../../core/subsystem.js";

const q = (v: unknown): string => (typeof v === "string" ? JSON.stringify(v) : isObj(v) && "value" in v ? q(v["value"]) : isObj(v) && typeof v["text"] === "string" ? JSON.stringify(v["text"]) : String(v));
/** `{ literal: "…" }`: the escape every kind takes; the text prints as written. */
const escaped = (v: unknown): boolean => isObj(v) && typeof v["literal"] === "string" && Object.keys(v).length === 1;

// ---- time

const TIME = /^([+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+))(ms|s)$/;
const FUNCTION = /^-?[A-Za-z][A-Za-z0-9-]*\(/;
type TimeRead = { readonly ms: number } | { readonly opaque: true } | { readonly bad: KindProblem };
const BAD_TIME = (v: unknown): TimeRead => ({ bad: problem(`${q(v)} is not a time`, 'write a number (milliseconds) or a string with ms or s ("0.2s")') });

/** The milliseconds a time value holds (a number, a `ms`/`s` string, the model's `number` or `string` literal), `opaque` for CSS text the browser reads (`calc()`, `{ literal }`), or why it is no time. */
export function readTime(v: unknown): TimeRead {
  if (escaped(v)) return { opaque: true };
  let raw: unknown = v;
  if (isObj(v) && typeof v["kind"] === "string") {
    if (v["kind"] === "css") return { opaque: true };
    if (v["kind"] !== "number" && v["kind"] !== "string") return BAD_TIME(v);
    raw = v["value"];
  }
  if (typeof raw === "number") return Number.isFinite(raw) ? { ms: raw } : BAD_TIME(raw);
  if (typeof raw !== "string") return BAD_TIME(v);
  const m = TIME.exec(raw.trim());
  if (m) return { ms: Math.round(Number(m[1]) * (m[2] === "s" ? 1000 : 1) * 1e6) / 1e6 };
  return FUNCTION.test(raw.trim()) ? { opaque: true } : BAD_TIME(raw);
}

/** Why a time is below `min` (a duration: 0; a delay has no floor), or undefined. What is no time is the grammar's to refuse. The message quotes the value as written. */
export function timeProblem(v: unknown, settings: KindCheckSettings = {}): KindProblem | undefined {
  const r = readTime(v);
  if ("ms" in r && settings.min !== undefined && r.ms < settings.min) return problem(`${q(v)} is below ${settings.min}: a duration cannot be negative`, `write ${settings.min} or more (a delay may be negative)`);
  return undefined;
}

/** A time in milliseconds, as the model holds it: `"0.2s"` is 200 (Q677). A value that is no time, or is CSS text, is returned as it is; a number already in ms is the same object. */
export function normalizeTime(v: unknown): unknown {
  const r = readTime(v);
  if (!("ms" in r)) return v;
  if (typeof v === "number") return v;
  if (isObj(v) && v["kind"] === "number" && v["value"] === r.ms) return v;
  return { kind: "number", value: r.ms };
}

/** A time as text in the unit it is held in: `200` is `200ms` (a number never loses its unit). CSS text prints as written. */
export function printTime(v: unknown): string {
  const r = readTime(v);
  if ("ms" in r) return `${printNumber(r.ms)}ms`;
  if ("bad" in r) throw new Error(`printTime: ${q(v)} is not a time`);
  return printText(v);
}
