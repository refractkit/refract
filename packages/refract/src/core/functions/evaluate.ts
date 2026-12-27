// The chain evaluator (ADR 0008 decision 3, spec 72 section 4; M1.T3.S5): a value and its modifiers, `[{ adjust: … }, { alpha: … }]`, checked entry by entry (the entry's shape, the
// function's name, its source kind, its argument by the function's own schema, the operand kinds) and evaluated through each function's JS form. It reads no function and no kind by
// name: the function table and the kind table are given (core's, the subsystems' own), so core names no domain. The first failing entry is reported at its path, and the chain stops there.
import { CODES } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { LENGTH_UNITS } from "../grammar/literals.js";
import { parseAlias } from "../grammar/values.js";
import { nearest } from "../schema/builder.js";
import type { ArgumentSpec, FnContext, FnValue, FunctionSpec, KindSpec, RangeSpec } from "../subsystem.js";
import { hasOwn, isObj } from "../is-obj.js";

/** The functions by name: core's and every subsystem's, merged by the registry (a name has one owner). */
export type FunctionTable = Readonly<Record<string, FunctionSpec>>;
/** The kinds by name: a subsystem's own, then core's base kinds. */
export type KindTable = Readonly<Record<string, KindSpec>>;

export interface EvalContext {
  /** The raw-theme path of the value the chain is on; an entry is `<path>.modifiers[i]`, its argument `<path>.modifiers[i].<fn>`. */
  readonly path: string;
  readonly functions: FunctionTable;
  /** The kinds: a value's kind is read as its base kind (a sub-kind such as opacity is a number), a literal operand of a kind is read by its `parse`, a result is mapped by its `normalize`. */
  readonly kinds: KindTable;
  /** A token's resolved value by path, or undefined when there is none. */
  readonly resolve: (path: string) => FnValue | undefined;
  /** Px per rem; 16 when absent. */
  readonly rootSize?: number;
  /**
   * The value is in a live tree, so a function with `live: false` is an error. The caller sets it from the model: the seed's `live?: true` (`Token.live`), or a source that is an
   * `{ external }` or `{ var }` (then the source value may have no `value`: the chain can only be an expression).
   */
  readonly live?: boolean;
  /** The kind the token the chain is on names (`time`), where its computed source value (a number) has forgotten it. */
  readonly sourceKind?: string;
  /** A token's kind by path, for a nested derivation's source. */
  readonly kindOf?: (path: string) => string | undefined;
}

export interface ChainResult {
  /** The resolved value; absent when an entry failed, or when the chain can only be an expression (see `reason`). */
  readonly value?: FnValue;
  /** The kind the chain ends in (set unless an entry failed). */
  readonly kind?: string;
  /** The value cannot be resolved here: only the expression prints it. A value output that receives one is an adapter build error (S8, T4). */
  readonly expressionOnly?: true;
  /** The kind's `normalize` lowered the result at the end of the chain (a colour into sRGB): the build reports the count; `unmapped` is the end value before it. */
  readonly mapped?: true;
  readonly unmapped?: FnValue;
  /** Why the chain is expression-only. */
  readonly reason?: string;
  /** What the functions handed back through `context.data`, with the path of the entry: a check reads it once per token. */
  readonly data: readonly { readonly path: string; readonly fn: string; readonly data: unknown }[];
  readonly messages: readonly Message[];
}

const LENGTH = new RegExp(`^([+-]?(?:\\d+\\.?\\d*|\\.\\d+))(${[...LENGTH_UNITS].sort((a, b) => b.length - a.length).join("|")})$`, "i");

/** The pattern of a kind's written units (`"0.2s"`), built once per kind. */
const UNIT_PATTERNS = new WeakMap<object, RegExp>();
const unitPattern = (units: NonNullable<KindSpec["units"]>): RegExp => {
  let r = UNIT_PATTERNS.get(units);
  if (r === undefined) UNIT_PATTERNS.set(units, (r = new RegExp(`^([+-]?(?:\\d+\\.?\\d*|\\.\\d+))(${Object.keys(units.factors).sort((a, b) => b.length - a.length).join("|")})$`, "i")));
  return r;
};

/** A literal operand: a number, a length string (`"8px"`) or any other string (`kind: "string"`; a function that takes colours reads it by the kind's `parse`). */
export function literalOperand(v: unknown, kinds: KindTable = {}): FnValue | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return { kind: "number", value: v };
  if (typeof v !== "string") return undefined;
  for (const [name, spec] of Object.entries(kinds)) {
    const t = spec.units === undefined ? null : unitPattern(spec.units).exec(v.trim());
    if (t) return { kind: name, value: Math.round(Number(t[1]) * spec.units!.factors[t[2]!.toLowerCase()]! * 1e6) / 1e6 };
  }
  const m = LENGTH.exec(v.trim());
  if (m) return { kind: "length", value: Number(m[1]), unit: m[2]!.toLowerCase() };
  return { kind: "string", value: v };
}

/** The path a `{ ref }` or alias reads, or undefined. */
export function refPath(v: unknown): string | undefined {
  if (typeof v === "string") return parseAlias(v);
  return isObj(v) && typeof v["ref"] === "string" && (v["modifiers"] === undefined || (Array.isArray(v["modifiers"]) && v["modifiers"].length === 0)) && Object.keys(v).every((k) => k === "ref" || k === "modifiers") ? v["ref"] : undefined;
}
/** A nested derivation: `{ ref, modifiers: [≥ 1] }`. */
const isDerivation = (v: unknown): v is { ref: string; modifiers: unknown[] } => isObj(v) && typeof v["ref"] === "string" && Array.isArray(v["modifiers"]) && v["modifiers"].length > 0;

const mk = (code: keyof typeof CODES, path: string, problem: string, fix: string): Message => ({ code, level: CODES[code].level, path, problem, fix });
const show = (v: unknown): string => (typeof v === "string" ? JSON.stringify(v) : isObj(v) || Array.isArray(v) ? JSON.stringify(v) : String(v));
const inRange = (n: number, r: RangeSpec | undefined): boolean => r === undefined || ((r.min === undefined || (r.exclusiveMin ? n > r.min : n >= r.min)) && (r.max === undefined || n <= r.max));
const rangeText = (r: RangeSpec): string => (r.min !== undefined && r.max !== undefined ? `${r.min} to ${r.max}` : r.min !== undefined ? `${r.exclusiveMin ? "above" : "at least"} ${r.min}` : `at most ${r.max}`);
const a = (kind: string): string => (/^[aeiou]/.test(kind) ? `an ${kind}` : `a ${kind}`);

/** The units a kind is written with, when it has any (a time). */
const unitsOf = (kinds: KindTable, kind: string | undefined): KindSpec["units"] => (kind !== undefined && hasOwn(kinds, kind) ? kinds[kind]!.units : undefined);
/** A kind's name for the rules: a kind the table knows by its model name (`color`) is read as its entry (`colour`), and a sub-kind (`opacity`) as its base kind (`number`). */
export function baseKind(kinds: KindTable, kind: string): string {
  const own = hasOwn(kinds, kind) ? kinds[kind] : undefined;
  if (own) return own.base ?? kind;
  const byModel = Object.keys(kinds).find((k) => kinds[k]!.model === kind);
  return byModel === undefined ? kind : kinds[byModel]!.base ?? byModel;
}

/** Evaluates a chain on a value. A source with no `value` (an `{ external }` or `{ var }`) can only be an expression. */
export function evaluateChain(source: FnValue, modifiers: unknown, context: EvalContext): ChainResult {
  const messages: Message[] = [];
  const data: { path: string; fn: string; data: unknown }[] = [];
  const done = (extra: Partial<ChainResult> = {}): ChainResult => ({ data, messages, ...extra });
  if (!Array.isArray(modifiers)) return done({ messages: [mk("value.function-entry", `${context.path}.modifiers`, "the modifiers are a list of entries", "write a list: modifiers: [{ alpha: 0.5 }]")] });
  const kinds = context.kinds;
  let kind = baseKind(kinds, source.kind);
  let named = context.sourceKind ?? source.kind; // the kind as the token names it (`time`), which `kind` (its base) forgets
  let cur: FnValue | undefined = source.value === undefined ? undefined : { ...source, kind };
  let reason: string | undefined = source.value === undefined ? "the source has no value here (an external or var source): only the expression prints it" : undefined;
  const root = context.rootSize ?? 16;
  const toPx = (unit: string | undefined): number | undefined => (unit === "px" ? 1 : unit === "rem" ? root : undefined);
  for (let i = 0; i < modifiers.length; i++) {
    const at = `${context.path}.modifiers[${i}]`;
    const entry = modifiers[i];
    const fail = (m: Message): ChainResult => done({ messages: [...messages, m] });
    if (!isObj(entry) || Object.keys(entry).length !== 1) {
      return fail(mk("value.function-entry", at, `a modifier is an object with one function, ${show(entry)} is not`, "write one function per entry: { alpha: 0.5 }, then the next entry for the next function"));
    }
    const name = Object.keys(entry)[0]!;
    const spec = hasOwn(context.functions, name) ? context.functions[name] : undefined;
    const here = `${at}.${name}`;
    if (!spec) {
      const near = nearest(name, Object.keys(context.functions));
      return fail(mk("value.function-unknown", here, `${show(name)} is not a function${near ? ` (did you mean ${show(near)}?)` : ""}`, `write one of ${Object.keys(context.functions).join(", ")}`));
    }
    if (spec.takes && !spec.takes.includes(kind)) {
      return fail(mk("value.function-kind", here, `${name} takes ${spec.takes.map(a).join(" or ")}, and the value is ${a(kind)}`, spec.sourceFix ?? `use ${name} on ${spec.takes.map(a).join(" or ")}`));
    }
    if (context.live && spec.live === false) {
      return fail(mk("value.function-live", here, `${name} has no live form: it needs the mapped colours, and a live tree's colours are the browser's`, spec.liveFix ?? `${name} is not available in a live tree`));
    }
    const step = argument(spec, name, entry[name], { kind, unit: cur?.unit ?? source.unit, named }, here, context);
    if (!step.ok) return fail(step.message);
    messages.push(...step.messages);
    const returns = spec.returns === "same" ? kind : spec.returns;
    let next: FnValue | undefined;
    if (cur !== undefined && !step.pending) {
      const isLength = kind === "length";
      const u = isLength ? cur.unit ?? "px" : undefined;
      const ou = step.operand?.kind === "length" ? step.operand.unit ?? "px" : undefined;
      let operand = step.value;
      let blocked: string | undefined;
      if (isLength && spec.sameUnit && ou !== undefined && ou !== u) {
        // px and rem convert by `rootSize`; any other unit (em, %, vw …) has no value until the browser reads it
        const from = toPx(ou);
        const into = toPx(u);
        if (from === undefined || into === undefined) blocked = `${name} of ${u} and ${ou} has no value here (the browser reads ${from === undefined ? ou : u}): only the expression prints it`;
        else operand = ((step.value as number) * from) / into;
      }
      if (isLength && spec.lengthIn === "px" && toPx(u) === undefined) blocked = `${name} on a length in ${u} has no px value here: only the expression prints it`;
      if (blocked === undefined) {
        const px = isLength && spec.lengthIn === "px" ? toPx(u)! : 1;
        const before = messages.length;
        const out = spec.js((isLength ? (cur.value as number) * px : cur.value) as never, operand as never, jsContext(here, context, messages, data));
        if (messages.slice(before).some((m) => m.level === "error")) return done();
        if (typeof out === "number" && !Number.isFinite(out)) {
          return fail(mk("value.function-argument", here, `${name} of ${show(cur.value)} and ${show(operand)} is not a finite number (${out})`, spec.argument?.fix ?? "write an argument that gives a finite result"));
        }
        next = returns === "length" ? { kind: "length", value: (out as number) / px, unit: u ?? "px" } : { kind: returns, value: out };
      } else reason ??= blocked;
    } else reason ??= "an operand has no value here: only the expression prints it";
    cur = next;
    if (spec.returns !== "same") named = returns;
    kind = returns;
  }
  // the chain's result is brought into the kind's range once, at the end (the steps between run unmapped)
  let unmapped: FnValue | undefined;
  if (cur !== undefined && modifiers.length > 0) {
    const k = hasOwn(kinds, kind) ? kinds[kind] : undefined;
    if (k?.normalize) {
      const n = k.normalize(cur.value, { path: context.path, seed: false });
      if (n.mapped) unmapped = cur;
      cur = { ...cur, value: n.value };
    }
  }
  return done({ ...(unmapped && { mapped: true as const, unmapped }), ...(cur !== undefined && { value: cur }), kind, ...(cur === undefined && { expressionOnly: true as const, reason: reason ?? "the value has no resolved form here" }) });
}

const jsContext = (at: string, context: EvalContext, messages: Message[], data: { path: string; fn: string; data: unknown }[]): FnContext => ({
  rootSize: context.rootSize ?? 16,
  report: (code, problem, fix) => {
    const c = CODES[code as keyof typeof CODES];
    messages.push({ code, level: c ? c.level : "note", path: at, problem, ...(fix !== undefined && { fix }) });
  },
  data: (d) => {
    data.push({ path: at, fn: at.slice(at.lastIndexOf(".") + 1), data: d });
  },
});

interface Checked {
  readonly ok: true;
  readonly value: unknown;
  /** The one operand's value (for the unit rule), when the form is an operand. */
  readonly operand?: FnValue;
  /** An operand could not be resolved to a value (a nested chain that is an expression only). */
  readonly pending?: true;
  readonly messages: readonly Message[];
}

/** Checks and resolves one entry's argument by the function's schema. */
function argument(spec: FunctionSpec, name: string, arg: unknown, source: { kind: string; unit: string | undefined; named?: string }, at: string, context: EvalContext): Checked | { ok: false; message: Message } {
  const schema = spec.argument;
  const bad = (problem: string, fix: string, code: "value.function-argument" | "value.function-kind" = "value.function-argument", path = at) => ({ ok: false as const, message: mk(code, path, problem, fix) });
  if (!schema) return { ok: true, value: arg, messages: [] };
  if (schema.form === "keys") {
    if (!isObj(arg) || Object.keys(arg).length === 0) return bad(`${name} takes ${schema.describe}, ${show(arg)} is not`, schema.fix);
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(arg)) {
      const r = hasOwn(schema.keys, k) ? schema.keys[k] : undefined;
      if (!r) {
        const near = nearest(k, Object.keys(schema.keys));
        return bad(`${show(k)} is not a key of ${name}${near ? ` (did you mean ${show(near)}?)` : ""}`, `${name} takes ${schema.describe}`, "value.function-argument", `${at}.${k}`);
      }
      if (typeof v !== "number" || !Number.isFinite(v) || !inRange(v, r)) return bad(`${name}.${k} is ${show(v)}, a number ${rangeText(r)} is expected`, schema.fix, "value.function-argument", `${at}.${k}`);
      out[k] = v;
    }
    return { ok: true, value: out, messages: [] };
  }
  if (schema.form === "candidates") return candidates(schema, name, arg, at, context);
  const op = operand(schema, name, arg, source, at, context);
  if (!op.ok) return op;
  return { ok: true, value: op.value.value, operand: op.value, ...(op.pending && { pending: true as const }), messages: op.messages };
}

type OperandOk = { ok: true; value: FnValue; pending?: true; messages: readonly Message[] };

/** One operand: a literal, a `{ ref }` or alias, or a nested derivation, as the schema allows; its kind and range checked. */
function operand(schema: Extract<ArgumentSpec, { form: "operand" }>, name: string, arg: unknown, source: { kind: string; unit: string | undefined; named?: string }, at: string, context: EvalContext): OperandOk | { ok: false; message: Message } {
  const want = schema.kind === "same" ? source.kind : baseKind(context.kinds, schema.kind);
  const bad = (problem: string, fix: string, code: "value.function-argument" | "value.function-kind" = "value.function-argument") => ({ ok: false as const, message: mk(code, at, problem, fix) });
  let value: FnValue | undefined;
  let pending = false;
  let literal = false;
  let messages: readonly Message[] = [];
  const path = refPath(arg);
  if (Array.isArray(arg)) return bad(`${name} takes one operand, and a list has ${arg.length}`, schema.fix);
  if (path !== undefined) {
    if (!schema.ref) return bad(`${name} takes a literal, and ${show(arg)} reads a token`, schema.fix);
    value = context.resolve(path);
    if (!value) return bad(`${show(path)} is not a token`, `read a token that exists, or write ${schema.describe}`);
  } else if (isDerivation(arg)) {
    if (!schema.derivation) return bad(`${name} takes ${schema.describe}, not a derivation${schema.derived ? `: ${schema.derived} gets its own token` : ""}`, `give the derived value its own token, and write { ref } to it`);
    const base = context.resolve(arg.ref);
    if (!base) return bad(`${show(arg.ref)} is not a token`, `read a token that exists`);
    const r = evaluateChain(base, arg.modifiers, { ...context, path: `${at}`, sourceKind: context.kindOf?.(arg.ref) });
    const firstError = r.messages.find((m) => m.level === "error");
    if (firstError) return { ok: false, message: firstError };
    messages = r.messages;
    if (r.value === undefined) {
      pending = true;
      value = { kind: r.kind ?? want, value: undefined };
    } else value = r.value;
  } else {
    value = literalOperand(arg, context.kinds);
    literal = true;
    // a kind with written units (a time: `"50ms"`, `"0.1s"`) beside a value of it takes them, and a bare number there has no unit: `calc(var(--d) + 50)` is invalid CSS
    const own = schema.kind === "same" ? unitsOf(context.kinds, source.named) : undefined;
    if (own !== undefined) {
      if (value?.kind === "number" && own.bare === "refused") return bad(`${name} takes ${a(source.named!)}, and ${show(arg)} is a number with no unit`, `write ${a(source.named!)} with its unit: ${name}(…, "${arg}${own.base}")`, "value.function-kind");
    } else if (value !== undefined && unitsOf(context.kinds, value.kind) !== undefined) return bad(`${name} takes ${schema.describe}, and ${show(arg)} is ${a(value.kind)}`, schema.fix, "value.function-kind");
    if (value === undefined || (value.kind === "string" && want !== "string")) return bad(`${name} takes ${schema.describe}, ${show(arg)} is not`, schema.fix);
  }
  // a kind with units takes values of it: a token that is a number (or any other kind) has no unit to add, as a bare number has none
  const wanted = !literal && schema.kind === "same" ? unitsOf(context.kinds, source.named) : undefined;
  if (wanted !== undefined) {
    const from = path ?? (isDerivation(arg) ? arg.ref : undefined);
    const k = from === undefined ? undefined : context.kindOf?.(from);
    if (k !== undefined && k !== source.named) return bad(`${name} takes ${a(source.named!)}, and ${show(from)} is ${a(k)} with no unit`, `read ${a(source.named!)} token, or write ${a(source.named!)} with its unit: ${name}(…, "50${wanted.base}")`, "value.function-kind");
  }
  value = { ...value, kind: baseKind(context.kinds, value.kind) };
  // a bare number written where a length is wanted has no unit: the expression would print `calc(10px + 4)`, which CSS rejects (R36), so it is an error with the fix
  if (literal && value.kind === "number" && want === "length") return bad(`${name} takes a length, and ${show(arg)} is a number with no unit`, `write a length: ${name}(…, "${arg}px")`, "value.function-kind");
  if (value.kind !== want) {
    const lengthWhereNumber = want === "number" && value.kind === "length";
    const fix = lengthWhereNumber && schema.lengthFix ? schema.lengthFix : !literal ? `read a token of the ${want} kind, or write ${schema.describe}` : lengthWhereNumber ? `${name} takes a number: write a plain number` : schema.fix;
    return bad(`${name} takes ${a(want)}, and ${show(arg)} is ${a(value.kind)}`, fix, "value.function-kind");
  }
  if (!pending && typeof value.value === "number" && !inRange(value.value, schema.range)) return bad(`${name} is ${show(value.value)}, a number ${rangeText(schema.range!)} is expected`, schema.fix);
  return { ok: true, value, ...(pending && { pending: true as const }), messages };
}

/** `contrast`-shaped: a list, or `{ candidates, method? }`; each candidate a `{ ref }` or a literal of the kind (read by the kind's `parse`, mapped by its `normalize`). The value is `{ candidates, method }`. */
function candidates(schema: Extract<ArgumentSpec, { form: "candidates" }>, name: string, arg: unknown, at: string, context: EvalContext): Checked | { ok: false; message: Message } {
  const bad = (problem: string, fix: string, path = at, code: "value.function-argument" | "value.function-kind" = "value.function-argument") => ({ ok: false as const, message: mk(code, path, problem, fix) });
  const kind = hasOwn(context.kinds, schema.kind) ? context.kinds[schema.kind] : undefined;
  const messages: Message[] = [];
  let list: unknown;
  let method = schema.methods[0]!;
  if (Array.isArray(arg)) list = arg;
  else if (isObj(arg)) {
    for (const k of Object.keys(arg)) {
      if (k !== "candidates" && k !== "method" && k !== "over") {
        const near = nearest(k, ["candidates", "method", "over"]);
        return bad(`${show(k)} is not a key of ${name}${near ? ` (did you mean ${show(near)}?)` : ""}`, schema.fix, `${at}.${k}`);
      }
    }
    list = arg["candidates"];
    if (arg["method"] !== undefined) {
      if (typeof arg["method"] !== "string" || !schema.methods.includes(arg["method"])) return bad(`the method ${show(arg["method"])} is not one of ${schema.methods.map(show).join(", ")}`, `write method: ${show(schema.methods[0])}${schema.methods.length > 1 ? ` or ${show(schema.methods[1])}` : ""}`, `${at}.method`);
      method = arg["method"];
    }
  } else return bad(`${name} takes ${schema.describe}, ${show(arg)} is not`, schema.fix);
  if (!Array.isArray(list) || list.length < schema.min) return bad(`${name} takes at least ${schema.min} candidates, ${Array.isArray(list) ? `got ${list.length}` : "none were written"}`, schema.fix);
  const out: unknown[] = [];
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    const where = Array.isArray(arg) ? `${at}[${i}]` : `${at}.candidates[${i}]`;
    const path = refPath(c);
    if (path !== undefined) {
      const v = context.resolve(path);
      if (!v) return bad(`${show(path)} is not a token`, "read a token that exists", where);
      if (baseKind(context.kinds, v.kind) !== schema.kind) return bad(`${name} candidates are ${schema.kind}s, and ${show(path)} is ${a(baseKind(context.kinds, v.kind))}`, `read a ${schema.kind} token, or write a ${schema.kind} literal`, where, "value.function-kind");
      out.push(v.value);
    } else if (isDerivation(c)) return bad(`a ${name} candidate is a token or a literal, not a derivation`, "give the derived colour its own token, and write { ref } to it", where);
    else {
      if (typeof c !== "string") return bad(`${show(c)} is not a candidate`, schema.fix, where);
      const p = kind?.parse?.(c);
      if (p === undefined) return bad(`${show(c)} is not ${a(schema.kind)}`, schema.fix, where);
      if ("problem" in p) return bad(p.problem.problem, p.problem.fix, where);
      // a literal is an authored value: outside the kind's range it gets the kind's seed warning, and it is judged mapped
      for (const m of kind!.normalize?.(p.value, { path: where, seed: true }).messages ?? []) messages.push({ code: m.code, level: CODES[m.code as keyof typeof CODES]?.level ?? "warning", path: where, problem: m.problem, fix: m.fix });
      out.push(kind!.normalize ? kind!.normalize(p.value, { path: where, seed: false }).value : p.value);
    }
  }
  // `over` (Q1056): more backgrounds the pick is judged on, each a token of the kind, read in the same combination as the source
  const over: unknown[] = [];
  const extra = isObj(arg) ? arg["over"] : undefined;
  if (extra !== undefined) {
    if (!Array.isArray(extra) || extra.length === 0) return bad(`${name}.over takes a list of references`, 'write over: [ref("colors.accent.hover")], or drop over', `${at}.over`);
    for (let i = 0; i < extra.length; i++) {
      const where = `${at}.over[${i}]`;
      // the grammar admits only `{ ref }` here and an unknown path is `ref.unknown-token`'s: what reaches this has a value
      const path = refPath(extra[i])!;
      const v = context.resolve(path);
      if (!v) return bad(`${show(path)} is not a token`, "read a token that exists", where);
      if (baseKind(context.kinds, v.kind) !== schema.kind) return bad(`${name} backgrounds are ${schema.kind}s, and ${show(path)} is ${a(baseKind(context.kinds, v.kind))}`, `read a ${schema.kind} token`, where, "value.function-kind");
      over.push(v.value);
    }
  }
  return { ok: true, value: { candidates: out, method, ...(over.length > 0 && { over }) }, messages };
}
