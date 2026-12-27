// The JSON Schema emitter (A0002 decision 2): a draft 2020-12 document, one `$defs` entry per named definition,
// a union as the `if`/`then`/`else` chain of its table. It switches on `tag`; shape only. Internal in 0.2.
// Patterns are JS regex sources read in the `u` dialect (what Ajv and the builder use).
import { nearKeysOf } from "./builder.js";
import type { AnyNode, Case, DefNode, ObjNode, Test } from "./builder.js";
import { checkPattern, DefTable, proseOf } from "./emit-defs.js";

export type JsonSchema = { [k: string]: unknown };

/** `has` needs `properties` beside `required` (Ajv strictRequired). */
const test = (t: Test): JsonSchema =>
  "type" in t
    ? { type: t.type }
    : "has" in t
      ? { type: "object", anyOf: t.has.map((k) => ({ required: [k], properties: { [k]: true } })), ...(t.only && { maxProperties: 1 }) }
      : "hasKey" in t
        ? { type: "object", not: { propertyNames: { not: { pattern: checkPattern(t.hasKey) } } } } // some key matches
        : {};

/** A reference a `jsonRules` fragment may use: no `$new`, `$replace` or `null` anywhere below (a brand changes values only), but a field `fluid: null` (Q585). */
export const NO_MARKS_REF = "#/$defs/NoMarks";
export const NO_MARKS_FLUID_REF = "#/$defs/NoMarksFluid";
const noMarks = (fluid: boolean): JsonSchema => ({
  anyOf: [
    // `fluid: null` is the one null, in a domain that has a scaled length slot: it removes a scale's fluid (Q585, Q587)
    {
      type: "object",
      properties: { $new: false, $replace: false, ...(fluid && { fluid: { anyOf: [{ type: "null" }, { $ref: NO_MARKS_FLUID_REF }] } }) },
      additionalProperties: { $ref: fluid ? NO_MARKS_FLUID_REF : NO_MARKS_REF },
    },
    { type: "array", items: { $ref: fluid ? NO_MARKS_FLUID_REF : NO_MARKS_REF } },
    { type: "string" },
    { type: "number" },
    { type: "boolean" },
  ],
});

export function emitJsonSchema(root: DefNode, o: { id?: string } = {}): JsonSchema {
  const table = new DefTable<JsonSchema>((b) => JSON.stringify(b));

  const describe = (s: JsonSchema, lines: readonly string[]): JsonSchema => {
    if (lines.length > 0) s["description"] = lines.join("\n");
    return s;
  };

  function object(n: ObjNode): JsonSchema {
    const properties: Record<string, JsonSchema> = {};
    const required: string[] = [];
    for (const [k, p] of Object.entries(n.props)) {
      if (n.opts.internal?.includes(k)) continue;
      const s = schema(p.node);
      if (!p.optional) {
        required.push(k);
        if (p.missingHint && s["description"] === undefined) s["description"] = p.missingHint;
      }
      properties[k] = s;
    }
    for (const [k, t] of [...Object.entries(n.opts.retired ?? {}), ...Object.entries(n.opts.deny ?? {})]) properties[k] = { not: {}, description: t.fix ? `${t.problem}; ${t.fix}` : t.problem };
    const out: JsonSchema = { type: "object", properties };
    if (required.length > 0) out["required"] = required;
    if (n.opts.minProps) out["minProperties"] = n.opts.minProps.n;
    if (n.opts.maxProps) out["maxProperties"] = n.opts.maxProps.n;
    if (n.opts.jsonRules && n.opts.jsonRules.length > 0) out["allOf"] = n.opts.jsonRules.map((r) => ({ ...r }));
    const lines = proseOf(n);
    const rest = n.opts.rest;
    if (!rest) {
      out["additionalProperties"] = false;
      return describe(out, lines);
    }
    out["additionalProperties"] = schema(rest.value);
    const keys = Object.keys(n.props);
    const rk = schema(rest.key);
    out["propertyNames"] = keys.length > 0 ? { anyOf: [{ enum: keys }, rk] } : rk;
    const near = nearKeysOf(n);
    const long = near.filter((k) => k.length >= 5);
    const short = near.filter((k) => k.length === 4);
    if (long.length > 0) lines.push(`A child named one or two edits from a grammar key warns: ${long.join(", ")}.`);
    if (short.length > 0) lines.push(`A child that is one of these with two neighbouring characters swapped warns: ${short.join(", ")}.`);
    return describe(out, lines);
  }

  /**
   * The end of a chain when no case holds: it names the types the tests expected. With only `type` tests that is the
   * whole rule; a `has` test (an object with a key) can't be named by a type, so the end still rejects (`not: {}`).
   */
  const expected = (cases: readonly Case[]): JsonSchema | false => {
    const types: string[] = [];
    let keyed = false;
    for (const [t] of cases) {
      if ("else" in t) return false;
      if ("has" in t || "hasKey" in t) keyed = true;
      const ty = "type" in t ? t.type : "object";
      if (!types.includes(ty)) types.push(ty);
    }
    if (types.length === 0) return false;
    // One `type` per schema (a `type` array needs Ajv's `allowUnionTypes`; the published schema compiles on defaults).
    const named: JsonSchema = types.length === 1 ? { type: types[0] } : { anyOf: types.map((t) => ({ type: t })) };
    return keyed ? { ...named, not: {} } : named;
  };

  function chain(cases: readonly Case[], i: number): JsonSchema | boolean {
    const c = cases[i];
    if (!c) return expected(cases);
    const [t, n] = c;
    if ("else" in t) return schema(n);
    return { if: test(t), then: schema(n), else: chain(cases, i + 1) };
  }

  function schema(n: AnyNode): JsonSchema {
    switch (n.tag) {
      case "str": {
        const out: JsonSchema = { type: "string" };
        if (n.opts.pattern) out["pattern"] = checkPattern(n.opts.pattern);
        if (n.opts.notIn) out["not"] = { enum: [...n.opts.notIn] };
        return describe(out, proseOf(n));
      }
      case "num": {
        const out: JsonSchema = { type: n.opts.int ? "integer" : "number" };
        if (n.opts.gt !== undefined) out["exclusiveMinimum"] = n.opts.gt;
        if (n.opts.min !== undefined) out["minimum"] = n.opts.min;
        if (n.opts.max !== undefined) out["maximum"] = n.opts.max;
        return out;
      }
      case "bool":
        return { type: "boolean" };
      case "lit":
        return { const: n.value };
      case "oneof":
        return { enum: [...n.values] };
      case "unknown":
        return {};
      case "nil":
        return { type: "null" };
      case "arr":
        return { type: "array", items: schema(n.item), ...(n.opts.minItems && { minItems: n.opts.minItems.n }), ...(n.opts.maxItems && { maxItems: n.opts.maxItems.n }), ...(n.opts.unique && { uniqueItems: true }) };
      case "obj":
        return object(n);
      case "choice": {
        const c = chain(n.cases, 0);
        const s: JsonSchema = c === false ? { not: {} } : c === true ? {} : c;
        return describe(s, proseOf(n));
      }
      case "def":
        return { $ref: `#/$defs/${table.visit(n, schema)}` };
    }
  }

  table.visit(root, schema);
  const $defs: Record<string, JsonSchema> = {};
  for (const e of table.finish()) $defs[e.name] = e.body!;
  const used = JSON.stringify($defs);
  if (used.includes(NO_MARKS_REF)) $defs["NoMarks"] = noMarks(false);
  if (used.includes(NO_MARKS_FLUID_REF)) $defs["NoMarksFluid"] = noMarks(true);
  return { $schema: "https://json-schema.org/draft/2020-12/schema", ...(o.id !== undefined && { $id: o.id }), $ref: `#/$defs/${root.name}`, $defs };
}
