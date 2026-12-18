// The kinds' `check` hook (ADR 0008 decision 3, hook 2), called by core on every literal a token holds (the token's own value and each override), after the tokens and
// generators are made. A kind that says the value is not its own gives the message (`shape.out-of-range`, the problem and the fix as the kind wrote them), at the path
// the value was written. `print` is not called here: the printers read it from M1.T3.S8 on.
// One more finding that is not an error: a bare number under 4 in a slot that prints rem (`unit: "rem", base: 1` is 1px, printed 0.0625rem), most likely meant as 16.
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import type { Context, Expr, Token } from "../model/types.js";
import { isPlain } from "../schema/builder.js";
import { BASE_KINDS } from "../kinds.js";
import { slotData } from "../subsystem.js";
import type { KindProblem, KindSpec, Subsystem } from "../subsystem.js";

const msg = (code: Code, path: string, problem: string, fix: string): Message => ({ code, level: CODES[code].level, path, problem, fix });

const kindEntry = (sub: Subsystem, kind: string): KindSpec | undefined => {
  const own = sub.kinds && Object.prototype.hasOwnProperty.call(sub.kinds, kind) ? sub.kinds[kind] : undefined;
  return own ?? (Object.prototype.hasOwnProperty.call(BASE_KINDS, kind) ? (BASE_KINDS as Record<string, KindSpec>)[kind] : undefined);
};
/** A hook that returns anything but a problem object (a toy `() => true`) says nothing. */
const asProblem = (r: unknown): KindProblem | undefined => (isPlain(r) && typeof r["problem"] === "string" ? { problem: r["problem"], fix: typeof r["fix"] === "string" ? r["fix"] : "" } : undefined);

/** The messages of the kinds' `check` over the tokens of a merged theme (or a brand's theme), and the small-number note. */
export function checkKinds(subsystems: readonly Subsystem[], merged: Readonly<Record<string, unknown>>, tokens: readonly Token[], context: Pick<Context, "rootSize">): Message[] {
  const data = slotData(subsystems);
  const out: Message[] = [];
  for (const t of tokens) {
    const [domain, key] = t.path.split(".") as [string, string | undefined];
    const sub = subsystems.find((s) => s.key === domain);
    const spec = sub && key !== undefined ? sub.schema[key] ?? sub.schema["*"] : undefined;
    if (!sub || !spec || spec.tag !== "token") continue;
    const entry = kindEntry(sub, spec.kind);
    const slot = data[`${domain}.${key}`];
    const cells: [Expr, string][] = [[t.value, t.source ?? t.path], ...t.overrides.map((o): [Expr, string] => [o.value, o.source])];
    for (const [expr, path] of cells) {
      if (expr.kind !== "literal" || !entry?.check) continue;
      const bad = asProblem(entry.check(expr.value, { ...(slot?.min !== undefined && { min: slot.min }) }));
      if (bad) out.push(msg("shape.out-of-range", path, bad.problem, bad.fix));
    }
    // a slot's own base: a number under 4 where the slot prints rem
    const written = isPlain(merged[domain]) && isPlain((merged[domain] as Record<string, unknown>)[key!]) ? ((merged[domain] as Record<string, Record<string, unknown>>)[key!]!["unit"] as unknown) : undefined;
    const unit = typeof written === "string" ? written : slot?.unit;
    const v = t.value.kind === "literal" ? t.value.value : undefined;
    if (t.path === `${domain}.${key}` && unit === "rem" && v && v.kind === "length" && typeof v.value === "number" && "unit" in v && v.unit === "px" && !("from" in v && v.from === "string") && v.value > 0 && v.value < 4)
      out.push(
        msg(
          "build.unit-small",
          t.source ?? t.path,
          `${t.path} is ${v.value}px: a number is always px, and unit: "rem" prints it as ${Math.round((v.value / context.rootSize) * 1e4) / 1e4}rem`,
          `did you mean ${v.value * context.rootSize}? (${v.value * context.rootSize}px prints ${v.value}rem; or write the string "${v.value}rem")`,
        ),
      );
  }
  return out;
}
