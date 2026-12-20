// A small JSON Schema checker for the published schema (no validator is a dependency of the repo): the keywords `schema/theme.schema.json` uses, and no more.
// type, const, enum, properties, required, additionalProperties (boolean or schema), items, minItems, minimum, anyOf, oneOf, $ref ("#/$defs/<name>"), and `true`; $schema, $id, $defs, title and description are annotations.
const KNOWN = new Set(["type", "const", "enum", "properties", "required", "additionalProperties", "items", "minItems", "minimum", "anyOf", "oneOf", "$ref", "$schema", "$id", "$defs", "title", "description"]);
type S = boolean | { [k: string]: unknown };
const typeOf = (v: unknown): string => (v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v);
const isType = (v: unknown, t: string): boolean => (t === "number" ? typeof v === "number" : t === "integer" ? Number.isInteger(v) : typeOf(v) === t);

/** The errors of `doc` against `root`, each `$.path: what`; none when it validates. */
export function validate(root: S, doc: unknown): string[] {
  const out: string[] = [];
  const defs = (root as { $defs: Record<string, S> }).$defs;
  const check = (schema: S, v: unknown, at: string): string[] => {
    if (schema === true) return [];
    if (schema === false) return [`${at}: not allowed`];
    const s = schema as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    for (const k of Object.keys(s)) if (!KNOWN.has(k)) throw new Error(`schema-check: the keyword ${k} is not supported (at ${at})`);
    const errs: string[] = [];
    if (s["$ref"] !== undefined) return check(defs[(s["$ref"] as string).replace("#/$defs/", "")]!, v, at);
    for (const key of ["anyOf", "oneOf"] as const) {
      if (s[key] === undefined) continue;
      const tries = (s[key] as S[]).map((x) => check(x, v, at));
      const hits = tries.filter((e) => e.length === 0).length;
      // the message names the closest branch's first error, so a failure points at the field and not at the union
      const closest = tries.reduce((a, b) => (b.length < a.length ? b : a));
      if (key === "anyOf" && hits === 0) errs.push(`${at}: matches none of anyOf (closest: ${closest[0]})`);
      if (key === "oneOf" && hits !== 1) errs.push(hits === 0 ? `${at}: matches none of oneOf (closest: ${closest[0]})` : `${at}: matches ${hits} branches of oneOf, not one`);
    }
    if (s["type"] !== undefined && !([] as string[]).concat(s["type"]).some((t) => isType(v, t))) errs.push(`${at}: type ${typeOf(v)} is not ${JSON.stringify(s["type"])}`);
    if ("const" in s && JSON.stringify(s["const"]) !== JSON.stringify(v)) errs.push(`${at}: not ${JSON.stringify(s["const"])}`);
    if (s["enum"] !== undefined && !(s["enum"] as unknown[]).some((x) => JSON.stringify(x) === JSON.stringify(v))) errs.push(`${at}: ${JSON.stringify(v)} is not one of ${JSON.stringify(s["enum"])}`);
    if (typeof v === "number" && s["minimum"] !== undefined && v < s["minimum"]) errs.push(`${at}: below ${s["minimum"]}`);
    if (Array.isArray(v)) {
      if (s["minItems"] !== undefined && v.length < s["minItems"]) errs.push(`${at}: fewer than ${s["minItems"]} items`);
      if (s["items"] !== undefined) v.forEach((x, i) => errs.push(...check(s["items"], x, `${at}[${i}]`)));
    } else if (v !== null && typeof v === "object") {
      const o = v as Record<string, unknown>;
      for (const k of s["required"] ?? []) if (!(k in o)) errs.push(`${at}: missing ${k}`);
      for (const [k, x] of Object.entries(o)) {
        if (s["properties"] !== undefined && k in s["properties"]) errs.push(...check(s["properties"][k], x, `${at}.${k}`));
        else if (s["additionalProperties"] === false) errs.push(`${at}: ${k} is not allowed`);
        else if (typeof s["additionalProperties"] === "object") errs.push(...check(s["additionalProperties"], x, `${at}.${k}`));
      }
    }
    return errs;
  };
  out.push(...check(root, doc, "$"));
  return out;
}
