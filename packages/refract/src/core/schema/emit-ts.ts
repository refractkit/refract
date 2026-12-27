// The TypeScript emitter (A0002 decision 2): one `export type <Name> = …;` per named definition, as plain `.d.ts` text.
// It switches on `tag` (AnyNode is a closed union); nodes carry no emit methods. Internal in 0.2.
// The types accept a superset of what the shape check accepts (a rest child is typed as the union with the grammar
// keys' types; reserved names, ranges and patterns are not typed): the check is the authority.
import { nearKeysOf } from "./builder.js";
import type { AnyNode, Case, ChoiceNode, DefNode, ObjNode, Prop } from "./builder.js";
import { DefTable, proseOf, SchemaEmitError } from "./emit-defs.js";

export { SchemaEmitError } from "./emit-defs.js";

export interface EmitTsOptions {
  /** Roots that also get an `<Name>Input` type: the root's own object with every `tsOptional` key optional. */
  input?: readonly DefNode[];
  /** The type text written for the token path of a value object's `ref` (default `"string"`); `external` paths stay `string`. */
  tokenPath?: string;
}

const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const key = (k: string): string => (IDENT.test(k) ? k : JSON.stringify(k));
const esc = (s: string): string => s.replace(/\*\//g, "*\\/");
const doc = (lines: readonly string[], ind: string): string[] =>
  lines.length === 0 ? [] : lines.length === 1 ? [`${ind}/** ${esc(lines[0]!)} */`] : [`${ind}/**`, ...lines.map((l) => `${ind} * ${esc(l)}`), `${ind} */`];

/** A union or an intersection outside any braces: its text needs parentheses before `[]`. */
const topLevelOperator = (t: string): boolean => {
  let depth = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (c === "{" || c === "(" || c === "[") depth++;
    else if (c === "}" || c === ")" || c === "]") depth--;
    else if (depth === 0 && (c === "|" || c === "&")) return true;
  }
  return false;
};

export function emitTs(roots: readonly DefNode[], o: EmitTsOptions = {}): string {
  const table = new DefTable<string>((b) => b);
  const rootNames = new Set(roots.map((r) => r.name));
  const inputs = o.input ?? [];
  for (const r of inputs) if (!rootNames.has(r.name)) throw new SchemaEmitError(`input root "${r.name}" is not in roots`);
  const inputRoots = new Set(inputs.map((r) => r.name));

  /** The `has` keys of every case but `i`, in case order, each once. */
  const otherKeys = (cases: readonly Case[], i: number): string[] => {
    const out: string[] = [];
    cases.forEach(([t], j) => {
      if (j !== i && "has" in t) for (const k of t.has) if (!out.includes(k)) out.push(k);
    });
    return out;
  };

  /** The union members of a node's text (a choice flattens, so `A | B` is one list). */
  function members(n: AnyNode, path: string, top: boolean, asInput: boolean, ind: string): string[] {
    if (n.tag !== "choice") return [text(n, path, top, asInput, ind)];
    const out: string[] = [];
    n.cases.forEach(([, b], i) => {
      const parts = b.tag === "choice" ? members(b, path, false, false, ind) : [branch(b, otherKeys(n.cases, i), path, ind)];
      for (const m of parts) if (!out.includes(m)) out.push(m);
    });
    // A branch that admits nothing in TS (an alias-only string case in a TS theme) adds no member.
    return out.length > 1 ? out.filter((m) => m !== "never") : out;
  }

  /** An object branch of a choice with `has` cases: keys of the other cases it doesn't declare are `never`. */
  function branch(b: AnyNode, others: string[], path: string, ind: string): string {
    const o = b.tag === "obj" ? b : b.tag === "def" && b.get().tag === "obj" ? (b.get() as ObjNode) : undefined;
    const miss = o ? others.filter((k) => !(k in o.props)) : [];
    if (!o || miss.length === 0) return text(b, path, false, false, ind);
    if (b.tag === "obj") return object(b, path, false, false, ind, miss);
    // A group that holds itself (a map whose values are this choice: a group of mixins in groups) is written inline with the `never` keys: its alias intersected with them (`Group & { css?: never }`) is not read as a group by a
    // declaration file (TS2353 on `mixins: { text: { body: { css } } }` against the built types).
    if (holdsItself(b) && Object.keys(o!.props).length === 0) return object(o!, path, false, false, ind, miss);
    return `${text(b, path, false, false, ind)} & { ${miss.map((k) => `${key(k)}?: never`).join("; ")} }`;
  }

  /** A map whose values are a choice that has this map as a case (a group of mixins in groups). */
  function holdsItself(n: AnyNode): boolean {
    const value = asObj(n)?.opts.rest?.value;
    return value?.tag === "def" && value.get().tag === "choice" && (value.get() as ChoiceNode).cases.some(([, c]) => c === n);
  }

  /** The object a node is or names (through a def), if any. */
  function asObj(n: AnyNode): ObjNode | undefined {
    return n.tag === "obj" ? n : n.tag === "def" && n.get().tag === "obj" ? (n.get() as ObjNode) : undefined;
  }

  /** The keys an object, or every case of a choice, declares as its own props. */
  function keysOf(n: AnyNode): string[] {
    const o = asObj(n);
    if (o) return Object.keys(o.props);
    const c = n.tag === "def" ? n.get() : n;
    return c.tag === "choice" ? [...new Set(c.cases.flatMap(([, b]) => keysOf(b)))] : [];
  }

  function prop(k: string, p: Prop, path: string, top: boolean, asInput: boolean, ind: string, tsOptionalKeys?: readonly string[]): string[] {
    if (p.tsOptional && !top) throw new SchemaEmitError(`tsOptional is only allowed on a root's own keys: ${path}.${k}`);
    const optional = (p.optional && !p.tsRequired) || (asInput && p.tsOptional === true) || (tsOptionalKeys?.includes(k) ?? false);
    const hint = !p.optional && p.missingHint ? doc([p.missingHint], ind) : [];
    return [...hint, `${ind}${key(k)}${optional ? "?" : ""}: ${text(p.node, `${path}.${k}`, false, false, ind)};`];
  }

  function object(n: ObjNode, path: string, top: boolean, asInput: boolean, ind: string, never: readonly string[] = []): string {
    const props = Object.entries(n.props).filter(([k]) => !n.opts.internal?.includes(k));
    const rest = n.opts.rest;
    // A retired or denied key the object declares as a prop (a partial's own `remove`) is the prop: written once, as the prop.
    const retired = [...Object.entries(n.opts.retired ?? {}), ...Object.entries(n.opts.deny ?? {}).filter(([k]) => !n.opts.tsDeny || n.opts.tsDeny.includes(k))].filter(([k]) => !(k in n.props));
    if (props.length === 0 && !rest && retired.length === 0) return "Record<string, never>";
    const inner = `${ind}  `;
    const lines = props.flatMap(([k, p]) => prop(k, p, path, top, asInput, inner, n.opts.tsOptionalKeys));
    for (const [k, t] of retired) lines.push(...doc([t.fix ? `${t.problem}; ${t.fix}` : t.problem], inner), `${inner}readonly ${key(k)}?: never;`);
    // A key a `has` branch excludes and the object already denies (`deny`, `retired`) is written once: a repeated one is a duplicate identifier.
    for (const k of never) if (!retired.some(([r]) => r === k)) lines.push(`${inner}${key(k)}?: never;`);
    if (rest) {
      const m = members(rest.value, `${path}[]`, false, false, inner);
      const keyType = rest.key.tag === "str" && rest.key.opts.tsKey ? rest.key.opts.tsKey : "string";
      // A `string` index signature must accept every named key's type; a pattern key type (tsKey) needs only those it matches.
      // A named prop that is a group that holds itself (a group of mixins beside the components) joins the index type with the keys of the rest child written `never`:
      // without them its index signature is a contextual type for every key of every child, and the editor checks the file slower.
      const childKeys = n.opts.tsRestNever ? keysOf(rest.value) : [];
      if (keyType === "string")
        for (const [k, p] of props) {
          const held = childKeys.length > 0 && holdsItself(p.node);
          for (const x of members(p.node, `${path}.${k}`, false, false, inner)) {
            const y = held ? `${x} & { ${childKeys.map((c) => `${key(c)}?: never`).join("; ")} }` : x;
            if (!m.includes(y)) m.push(y);
          }
        }
      if ((never.length > 0 || retired.length > 0 || props.some(([k, p]) => p.optional || (asInput && p.tsOptional === true) || (n.opts.tsOptionalKeys?.includes(k) ?? false))) && !m.includes("undefined")) m.push("undefined");
      const near = nearKeysOf(n);
      const long = near.filter((k) => k.length >= 5);
      const short = near.filter((k) => k.length === 4);
      if (long.length > 0) lines.push(...doc([`A child named one or two edits from a grammar key warns: ${long.join(", ")}.`], inner));
      if (short.length > 0) lines.push(...doc([`A child that is one of these with two neighbouring characters swapped warns: ${short.join(", ")}.`], inner));
      lines.push(`${inner}[k: ${keyType}]: ${m.join(" | ")};`);
    }
    return `{\n${lines.join("\n")}\n${ind}}`;
  }

  function text(n: AnyNode, path: string, top: boolean, asInput: boolean, ind: string): string {
    switch (n.tag) {
      case "str":
        return n.opts.tsType ?? (n.opts.tsPath ? (o.tokenPath ?? "string") : "string");
      case "num":
        return "number";
      case "bool":
        return "boolean";
      case "lit":
        return JSON.stringify(n.value);
      case "oneof":
        return n.values.map((x) => JSON.stringify(x)).join(" | ");
      case "unknown":
        return "unknown";
      case "nil":
        return "null";
      case "arr": {
        const m = members(n.item, `${path}[]`, false, false, ind);
        // The item type, in parentheses where an array of it would otherwise bind wrong (`readonly "a" | "b"[]`).
        const item = m.length > 1 || topLevelOperator(m[0]!) ? `(${m.join(" | ")})` : m[0]!;
        // Exactly n items (minItems and maxItems equal) is a tuple.
        const fixed = n.opts.minItems && n.opts.maxItems && n.opts.minItems.n === n.opts.maxItems.n && n.opts.maxItems.n <= 8 ? n.opts.maxItems.n : 0;
        if (fixed > 0) return `readonly [${Array<string>(fixed).fill(item).join(", ")}]`;
        return `readonly ${item}[]`;
      }
      case "obj":
        return object(n, path, top, asInput, ind);
      case "choice":
        return members(n, path, top, asInput, ind).join(" | ");
      case "def":
        return table.visit(n, (g) => text(g, n.name, rootNames.has(n.name), false, ""));
    }
  }

  for (const r of roots) table.visit(r, (g) => text(g, r.name, true, false, ""));
  const entries = table.finish();
  const lines: string[] = [];
  for (const e of entries) {
    lines.push(...doc(proseOf(e.node), ""), `export type ${e.name} = ${e.body};`);
    if (inputRoots.has(e.name)) {
      if (table.get(`${e.name}Input`)) throw new SchemaEmitError(`two definitions named "${e.name}Input" differ`);
      lines.push(`export type ${e.name}Input = ${text(e.node, e.name, true, true, "")};`);
    }
  }
  return lines.map((l) => `${l}\n`).join("");
}
