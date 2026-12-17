// The walk the two emitters share (A0002 decision 2): named definitions collected in first-needed order, deduplicated
// by node or by body, a real clash an error, a definition's name checked. Internal in 0.2.
import type { AnyNode, DefNode } from "./builder.js";

export class SchemaEmitError extends Error {}

const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
/** TypeScript reserved words and the built-in type names: not usable as an `export type` name. */
const RESERVED = new Set(
  (
    "break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with " +
    "implements interface let package private protected public static yield await async " +
    "string number boolean object unknown never any undefined symbol bigint"
  ).split(" "),
);

export interface DefEntry<B> {
  name: string;
  /** The body node of the first definition met under this name. */
  node: AnyNode;
  body?: B;
}

/** Collects `def` nodes. `B` is a body as an emitter builds it; `show` makes it comparable text. */
export class DefTable<B> {
  private readonly entries = new Map<string, DefEntry<B>>();
  private readonly seen = new Map<string, Set<AnyNode>>();
  private readonly order: DefEntry<B>[] = [];
  /** Second bodies met while the first was still being built (recursion): compared once every body is done. */
  private readonly pending: [string, string][] = [];

  constructor(private readonly show: (b: B) => string) {}

  get(name: string): DefEntry<B> | undefined {
    return this.entries.get(name);
  }

  /** Register a def (its name is reserved before its body is built, so recursion works) and return its name. */
  visit(d: DefNode, build: (body: AnyNode) => B): string {
    if (!IDENT.test(d.name) || RESERVED.has(d.name)) throw new SchemaEmitError(`"${d.name}" can't be a type name: use an identifier that is not a TypeScript keyword or built-in type`);
    const g = d.get();
    const e = this.entries.get(d.name);
    if (!e) {
      const entry: DefEntry<B> = { name: d.name, node: g };
      this.entries.set(d.name, entry);
      this.seen.set(d.name, new Set([g]));
      this.order.push(entry);
      entry.body = build(g);
      return d.name;
    }
    const seen = this.seen.get(d.name)!;
    if (seen.has(g)) return d.name;
    seen.add(g);
    const body = this.show(build(g));
    if (e.body === undefined) this.pending.push([d.name, body]);
    else if (this.show(e.body) !== body) throw new SchemaEmitError(`two definitions named "${d.name}" differ`);
    return d.name;
  }

  /** Check the clashes met during recursion; the definitions in first-needed order. */
  finish(): readonly DefEntry<B>[] {
    for (const [name, body] of this.pending) if (this.show(this.entries.get(name)!.body!) !== body) throw new SchemaEmitError(`two definitions named "${name}" differ`);
    return this.order;
  }
}

/** A regex source must be valid in the `u` dialect (the one Ajv and the builder use). */
export function checkPattern(p: RegExp): string {
  if (p.flags) throw new SchemaEmitError(`a pattern with flags can't be a JSON Schema pattern: ${String(p)}`);
  try {
    new RegExp(p.source, "u");
  } catch {
    throw new SchemaEmitError(`the pattern ${String(p)} is not valid with the "u" flag`);
  }
  return p.source;
}

/** The prose lines of a node (`expect`, `what`, `where`), as written. */
export function proseOf(n: AnyNode): string[] {
  const out: (string | undefined)[] = [];
  if (n.tag === "choice") out.push(n.opts.expect);
  else if (n.tag === "str") out.push(n.opts.what);
  else if (n.tag === "obj") out.push(n.opts.what, n.opts.where);
  return out.filter((s): s is string => !!s);
}
