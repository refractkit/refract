// The kinds' `check` hook (ADR 0008 decision 3, hook 2), called by core on every literal a token holds (the token's own value and each override), after the tokens and
// generators are made. A kind that says the value is not its own gives the message (`shape.out-of-range`, the problem and the fix as the kind wrote them), at the path
// the value was written. `print` is not called here: the printers read it from M1.T3.S8 on.
// One more finding that is not an error: a bare number under 4 in a slot that prints rem (`unit: "rem", base: 1` is 1px, printed 0.0625rem), most likely meant as 16.
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import type { Context, Expr, Token } from "../model/types.js";
import { isPlain } from "../schema/builder.js";
import { BASE_KINDS, REFUSED } from "../kinds.js";
import type { Catalogue } from "../catalogue.js";
import type { Entry } from "../model/components.js";
import { checkSettings, slotData } from "../subsystem.js";
import { keyframesName } from "../names/index.js";
import type { KindProblem, KindSpec, Subsystem } from "../subsystem.js";
import { hasOwn } from "../is-obj.js";

const msg = (code: Code, path: string, problem: string, fix: string): Message => ({ code, level: CODES[code].level, path, problem, fix });

export const kindEntry = (sub: Subsystem, kind: string): KindSpec | undefined => {
  const own = sub.kinds && hasOwn(sub.kinds, kind) ? sub.kinds[kind] : undefined;
  return own ?? (hasOwn(BASE_KINDS, kind) ? (BASE_KINDS as Record<string, KindSpec>)[kind] : undefined);
};
/** A hook that returns anything but a problem object (a toy `() => true`) says nothing. */
const asProblem = (r: unknown): KindProblem | undefined =>
  isPlain(r) && typeof r["problem"] === "string" ? { problem: r["problem"], fix: typeof r["fix"] === "string" ? r["fix"] : "", ...(typeof r["code"] === "string" && r["code"] in CODES && { code: r["code"] as Code }) } : undefined;

/** The messages of the kinds' `check` over the tokens of a merged theme (or a brand's theme), and the small-number note. */
export function checkKinds(subsystems: readonly Subsystem[], merged: Readonly<Record<string, unknown>>, tokens: readonly Token[], context: Pick<Context, "rootSize">, scope = ""): Message[] {
  const at = (p: string): string => (scope === "" ? p : `${scope}.${p}`);
  const data = slotData(subsystems);
  const out: Message[] = [];
  for (const t of tokens) {
    const [domain, key] = t.path.split(".") as [string, string | undefined];
    const sub = subsystems.find((s) => s.key === domain);
    const spec = sub && key !== undefined ? sub.schema[key] ?? sub.schema["*"] : undefined;
    if (!sub || !spec || spec.tag !== "token") continue;
    // a token the generators add may have a kind of its own (a live scale's `ratio` and `px` are numbers, not the slot's kind: an opacity scale's ratio is above 1, Q837); any other token has its slot's
    const entry = (t.kind !== spec.kind && (t.kind === "number") ? kindEntry(sub, t.kind) : undefined) ?? kindEntry(sub, spec.kind);
    const slot = data[`${domain}.${key}`];
    const cells: [Expr, string][] = [[t.value, t.source ?? t.path], ...t.overrides.map((o): [Expr, string] => [o.value, o.source])];
    for (const [expr, path] of cells) {
      // a literal is checked by its value, a structured value (the model's `struct`) as the whole expression
      if ((expr.kind !== "literal" && expr.kind !== "struct") || !entry?.check) continue;
      const bad = asProblem(entry.check(expr.kind === "literal" ? expr.value : expr, checkSettings(slot)));
      if (bad) out.push(msg(bad.code ?? "shape.out-of-range", path, bad.problem, bad.fix));
      // a literal that passed brings itself into range: the colour kind maps (a seed outside sRGB is a warning at the token's path; every literal is an authored one here)
      else if (expr.kind === "literal" && entry.normalize)
        for (const m of entry.normalize(expr.value, { path, seed: true }).messages ?? []) if (m.code in CODES) out.push(msg(m.code as Code, path, m.problem, m.fix));
    }
    // a token of a `name` kind is read by name, so no mode, table or width re-values it (ADR 0008 d3)
    if (entry?.reference === "name")
      for (const o of t.overrides)
        out.push(msg("build.name-kind-revalued", o.source, `${at(t.path)} is read by its name, and ${at(o.source)} gives it another value under a condition`, `write ${t.path} once, with no modes, theme table or width table; a name cannot follow a mode${entry.revaluedFix ? `. ${entry.revaluedFix}` : ""}`));
    // a slot's own base: a number under 4 where the slot prints rem
    const written = isPlain(merged[domain]) && isPlain((merged[domain] as Record<string, unknown>)[key!]) ? ((merged[domain] as Record<string, Record<string, unknown>>)[key!]!["unit"] as unknown) : undefined;
    const unit = typeof written === "string" ? written : slot?.unit;
    const v = t.value.kind === "literal" ? t.value.value : undefined;
    if (t.path === `${domain}.${key}` && unit === "rem" && v && v.kind === "length" && typeof v.value === "number" && "unit" in v && v.unit === "px" && !("from" in v && v.from) && v.value > 0 && v.value < 4)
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

/** The expression's canonical text: object keys sorted, a struct's layers sorted (an offset's place in a block says nothing), so a restatement in another order is the same value. */
function canon(v: unknown, key = ""): string {
  if (Array.isArray(v)) {
    const items = v.map((x) => canon(x));
    return `[${(key === "layers" ? items.sort() : items).join(",")}]`;
  }
  if (isPlain(v)) return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k], k)}`).join(",")}}`;
  return JSON.stringify(v) ?? "null";
}

/**
 * A scope (a brand) re-values a `name` kind token when its full form holds another value than the theme's for a token the theme has (ADR 0008 d3, ADR 0003 d7): an error naming
 * the token, at the path the brand wrote. A token the theme lacks is the brand's own, and fine. `base` is the theme's tokens, `brand` the brand's full form, `scope` its name (`brands.snappy`).
 */
export function checkNameKinds(subsystems: readonly Subsystem[], base: readonly Token[], brand: readonly Token[], scope = ""): Message[] {
  const out: Message[] = [];
  const own = new Map(base.map((t) => [t.path, canon(t.value)]));
  for (const t of brand) {
    const [domain, key] = t.path.split(".") as [string, string | undefined];
    const sub = subsystems.find((s) => s.key === domain);
    const spec = sub && key !== undefined ? sub.schema[key] ?? sub.schema["*"] : undefined;
    const entry = sub && spec && spec.tag === "token" ? kindEntry(sub, spec.kind) : undefined;
    if (entry?.reference !== "name" || !own.has(t.path)) continue;
    if (own.get(t.path) !== canon(t.value))
      out.push(msg("build.name-kind-revalued", t.source ?? t.path, `${scope === "" ? "" : `${scope}.`}${t.path} is read by its name, and this scope gives it another value than the theme's`, `remove it from the scope.${entry.revaluedFix ? ` ${entry.revaluedFix}` : ""}`));
  }
  return out;
}

/** What a name the page reads as a keyword (CSS-wide, or a word of the `animation` shorthand) would be mistaken for. */
const KEYWORDS = new Set(["initial", "inherit", "unset", "revert", "revert-layer", "default", "none", "infinite", "normal", "reverse", "alternate", "alternate-reverse", "forwards", "backwards", "both", "running", "paused", "ease", "ease-in", "ease-out", "ease-in-out", "linear", "step-start", "step-end"]);

/**
 * A token of the `name` reference form prints its name, `<prefix>-<name>` (ADR 0008 d3, Q951): the printed name is an identifier and no keyword, because `animation: none 1s` or `animation-name: infinite`
 * would read it as the keyword. An error at the token, with the way out: rename it, or set a prefix.
 */
export function checkNameForms(subsystems: readonly Subsystem[], tokens: readonly Token[], prefix = ""): Message[] {
  const out: Message[] = [];
  for (const t of tokens) {
    const [domain, key] = t.path.split(".") as [string, string | undefined];
    const sub = subsystems.find((s) => s.key === domain);
    const spec = sub && key !== undefined ? sub.schema[key] ?? sub.schema["*"] : undefined;
    const entry = sub && spec && spec.tag === "token" ? kindEntry(sub, spec.kind) : undefined;
    if (entry?.reference !== "name") continue;
    const printed = keyframesName(t.path.split(".").slice(2).join("-"), { prefix });
    const why = KEYWORDS.has(printed.toLowerCase()) ? `a CSS keyword (${printed})` : !/^-?[A-Za-z_\u0080-\uffff][\w\u0080-\uffff-]*$/.test(printed) ? `not a CSS identifier (${printed})` : undefined;
    if (why !== undefined) out.push(msg("name.invalid", t.source ?? t.path, `${t.path} is read by its name, which prints as ${printed}: ${why}, and a page would read it as something else`, `rename ${t.path.split(".").slice(2).join(".")}, or set a prefix in the config (prefix: "df" prints df-${printed})`));
  }
  return out;
}

/** The one word a literal-only value is: a text, or a `join` of texts (tokens`thin`); undefined for anything else. */
function wordOf(e: Expr): string | undefined {
  if (e.kind === "literal") {
    const v = e.value as { kind: string; value?: unknown; text?: string };
    return v.kind === "css" && typeof v.text === "string" ? v.text.trim() : v.kind === "string" && typeof v.value === "string" ? v.value.trim() : undefined;
  }
  if (e.kind === "derive" && e.fn === "join") {
    const parts = e.args.map(wordOf);
    return parts.every((p) => p !== undefined) ? parts.join("").trim() : undefined;
  }
  return undefined;
}
/** The word an expression stands for through references to tokens that hold one word (`ref` to a token written "thin"). */
function wordThrough(e: Expr, byPath: ReadonlyMap<string, Token>, depth = 0): string | undefined {
  if (e.kind === "ref" && depth < 8) {
    const t = byPath.get(e.path);
    return t === undefined ? undefined : wordThrough(t.value, byPath, depth + 1);
  }
  return wordOf(e);
}

/**
 * A word a slot refuses (`refuses`: the keywords its property cannot take) that reaches the value some way a literal check does not see: written through `tokens\`thin\``, read through a
 * reference to a token that holds it, or written in a component's `css` on a property the slot's domain belongs to. The message is the literal case's.
 */
export function checkRefusedWords(subsystems: readonly Subsystem[], tokens: readonly Token[], entries: readonly Entry[], catalogue: Catalogue): Message[] {
  const data = slotData(subsystems);
  const byPath = new Map(tokens.map((t) => [t.path, t] as const));
  const out: Message[] = [];
  const hit = (slot: { refuses?: readonly string[] } | undefined, e: Expr, path: string, direct: boolean): void => {
    if (slot?.refuses === undefined || (e.kind === "literal" && direct)) return;
    const word = wordThrough(e, byPath);
    if (word !== undefined && slot.refuses.includes(word)) {
      const bad = REFUSED(word);
      out.push(msg("shape.out-of-range", path, bad.problem, bad.fix));
    }
  };
  for (const t of tokens) {
    const [domain, key] = t.path.split(".") as [string, string | undefined];
    const slot = key === undefined ? undefined : data[`${domain}.${key}`];
    if (slot?.refuses === undefined) continue;
    hit(slot, t.value, t.source ?? t.path, true);
    for (const o of t.overrides) hit(slot, o.value, o.source, true);
  }
  for (const en of entries)
    for (const d of en.declarations) {
      const domain = catalogue.entries[d.property]?.domains?.[0];
      hit(domain === undefined ? undefined : data[domain], d.value, d.source, false);
    }
  return out;
}
