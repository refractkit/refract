// The toy token adapter (docs/output-interface-0.2.md, "The toy adapter"): the output interface's test. It prints `tokens.json` from `core.values()` and nothing else, and it imports core
// through the package's `exports` only, never a source path. Options (the instance's own keys): `aliases: "keep" | "resolve"` (default resolve) and `names: "path" | "identifier"` (default path).
// It declares its one message code (`codes`), the worked example of a package code the config's `messages` can set: `toy.alias-resolved`, a note on the theme's call when aliases were printed resolved.
import { defineAdapter } from "@refractkit/core/adapter";
import { obj, oneOf, opt } from "@refractkit/core/options";
import type { Core, EntryValue, Expr, ValueEntry } from "@refractkit/core/adapter";

/** A value as plain JSON: a colour as hex, a length as text, a structured value field by field. */
const plain = (core: Core, v: EntryValue | undefined): unknown => {
  if (v === undefined) return null;
  if (v.kind === "color") return core.spell(v, "hex");
  if (v.kind === "length") return `${v.value}${(v as { unit: string }).unit}`;
  if (v.kind === "time") return `${v.value}${(v as { unit: string }).unit}`;
  if (v.kind === "shadow") return (v.value as readonly Record<string, EntryValue>[]).map((layer) => Object.fromEntries(Object.entries(layer).map(([k, x]) => [k, plain(core, x)])));
  return (v as { value: unknown }).value;
};

/** A derivation as data: the function and its arguments, as a tree, and the paths it reads (found with `core.walk`). */
const derivationOf = (core: Core, e: Expr): { expression: unknown; reads: string[] } => {
  const tree = (x: Expr): unknown => (x.kind === "derive" ? { fn: x.fn, args: x.args.map(tree), ...(x.params && { params: x.params }) } : x.kind === "ref" ? { ref: x.path } : x.kind === "literal" ? { literal: x.value } : { kind: x.kind });
  const reads: string[] = [];
  core.walk(e, (n) => void (n.kind === "ref" && reads.push(n.path)));
  return { expression: tree(e), reads };
};

export const toy = defineAdapter({
  name: "toy",
  // the options a package adapter checks: the build reports a key outside these as `config.adapter-option`, and a wrong value with the shape messages
  options: obj({ aliases: opt(oneOf(["keep", "resolve"])), names: opt(oneOf(["path", "identifier"])) }),
  capabilities: { kinds: ["color", "length", "number", "string", "shadow", "fontFamily", "fontWeight", "lineHeight", "opacity", "time", "easing", "ratio", "strokeStyle"], cascade: "tokens" },
  // the codes it reports through ctx.report, in its own area (`toy.*`): `messages: { "toy.alias-resolved": "off" }` in the config silences this one, and ctx.report takes the level from here
  codes: { "toy.alias-resolved": { level: "note", doc: "#toy.alias-resolved" } },
  print(model, core, ctx) {
    const keep = ctx.options["aliases"] === "keep";
    const named = (path: string): string => (ctx.options["names"] === "identifier" ? core.identifier(path) : path);
    const out: Record<string, unknown> = {};
    let resolved = 0;
    // an alias kept as an alias follows the modes of the token it names: only the modes its own text changes in (`dep`) are printed
    const dep = new Map(model.tokens.map((t) => [t.path, t.dep ?? []]));
    for (const t of core.values(model) as ValueEntry[]) {
      if (!keep && t.alias !== undefined) resolved++;
      out[named(t.path)] = {
        ...(keep && t.alias !== undefined ? { alias: named(t.alias) } : { value: plain(core, t.value) }),
        ...(t.modes.length > 0 && !(keep && t.alias !== undefined && dep.get(t.path)!.length === 0) && { modes: t.modes.map((m) => ({ combo: m.combo, value: plain(core, m.value) })) }),
        ...(t.when.length > 0 && { when: t.when.map((w) => ({ condition: w.condition, ...(w.combo && { combo: w.combo }), value: plain(core, w.value) })) }),
        ...(t.derivation !== undefined && t.derivation.kind !== "ref" && { derivation: derivationOf(core, t.derivation) }),
      };
    }
    if (resolved > 0 && ctx.brand === undefined)
      ctx.report({ code: "toy.alias-resolved", path: "", problem: `${resolved} alias${resolved === 1 ? " is" : "es are"} printed as the value ${resolved === 1 ? "it reaches" : "they reach"}`, fix: 'write aliases: "keep" to print each as its alias' });
    return [{ path: ctx.brand === undefined ? "tokens.json" : `brands/${ctx.brand}/tokens.json`, contents: `${JSON.stringify(out, null, 2)}\n` }];
  },
});
