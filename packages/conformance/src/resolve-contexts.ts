// Which contexts the resolve form reads a part in (step 156b). Core's `contexts()` lists what the part's own rules tell apart; two things a target with no cascade must also get right are not in it, and are added here:
// what the part inherits from an ancestor in another look (a hovered root's colour, a mode the root `sets`), and a token that changes at a width, read by a part with no `at` rule.
import type { Core, Expr, ThemeModel } from "@refractkit/core/adapter";
import { contexts, entries, mergeEntries, parts, resolve, uncovered } from "@refractkit/core/query";
import type { PartContext, PartEntry } from "@refractkit/core/query";

const PROBE: PartEntry["declarations"] = [{ property: "opacity", value: { kind: "literal", value: { kind: "number", value: 1 } } }];
/** Whether an entry holds in a context, whatever the modes: core's own filter, asked with one declaration. */
const holds = (model: ThemeModel, part: string, e: PartEntry, context: PartContext): boolean => mergeEntries(model, part, [{ ...e, when: { ...e.when, mode: undefined }, declarations: PROBE }], context).size > 0;

const bare = (v: unknown): boolean => v === undefined || (typeof v === "object" && v !== null && Object.keys(v).length === 0);
/** Without its empty fields, at every depth. */
const tidy = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(tidy) : typeof v === "object" && v !== null ? Object.fromEntries(Object.entries(v).filter(([, x]) => !bare(x)).map(([k, x]) => [k, tidy(x)])) : v;
/** A context as a failure prints it; two that print alike are one. */
export const contextText = (c: PartContext): string => JSON.stringify(tidy(c));

/** The tokens the declarations read. */
function tokensOf(core: Core, list: readonly PartEntry[]): Set<string> {
  const out = new Set<string>();
  const read = (e: Expr | undefined): void => { if (e !== undefined) core.walk(e, (x) => { if (x.kind === "ref") out.add(x.path); }); };
  for (const e of list) for (const d of e.declarations) {
    if ("value" in d) read(d.value);
    else { read(d.varying.base); for (const c of d.varying.cells) read(c.value); }
  }
  return out;
}

/** The part at its own defaults under one ancestor, in each of that ancestor's looks that tells apart what the part can inherit; and the ancestor's entries that decide it. */
function under(core: Core, model: ThemeModel, part: string, ancestor: string): { contexts: PartContext[]; entries: PartEntry[] } {
  // an ancestor is given by its axes, states and aria (core's `PartFacts`): a look that needs more has no context here
  const looks = contexts(model, ancestor).filter((c) => c.pseudo === undefined && c.data === undefined && c.has === undefined);
  const below = ({ axes, states, aria, ancestors = [], ...page }: PartContext): PartContext => ({ ...page, ancestors: [...ancestors, { part: ancestor, axes, states, ...(aria !== undefined && { aria }) }] });
  const inherited = new Set(looks.flatMap((c) => resolve(model, part, below(c)).flatMap((w) => (w.inherited ? [w.property] : []))));
  const [component, name] = ancestor.split(".");
  const sets = new Set(model.rules.filter((r) => r.sets !== undefined && r.owner.path === `components.${component}` && (r.part ?? "root") === name).map((r) => r.order));
  const deciding = entries(model, ancestor).filter((e) => sets.has(e.order) || e.declarations.some(({ property: p }) => inherited.has(p) || [...core.longhandsOf(p)].some((l) => inherited.has(l))));
  // looks that hold the same deciding entries are one; the first of them keeps every combination of the modes the ancestor reads
  const sigs = new Set<string>(), kept = new Map<string, boolean>();
  const first = looks.filter((c) => {
    const look = JSON.stringify({ ...c, modes: undefined });
    if (!kept.has(look)) {
      const sig = deciding.map((e) => (holds(model, ancestor, e, c) ? "1" : "0")).join("");
      kept.set(look, deciding.length > 0 && !sigs.has(sig));
      sigs.add(sig);
    }
    return kept.get(look);
  });
  return { contexts: first.map(below), entries: deciding };
}

/**
 * Every context a part is read in: core's (`contexts()`), then the part at its defaults under each ancestor's looks (`under`); each again under every value but the default of each mode it does not name, alone; and each of those at every width where
 * a token the part reads or inherits changes (0 and each edge, so one width inside each range). `skip` is told what is left out.
 */
export function* contextsOf(core: Core, model: ThemeModel, part: string, skip: (why: string) => void): Generator<PartContext> {
  const own = contexts(model, part);
  const root = `${part.split(".")[0]}.root`;
  const held = new Set(parts(model));
  const ancestors = new Set([...(part === root ? [] : [root]), ...own.flatMap((c) => (c.ancestors ?? []).map((a) => a.part))].filter((p) => held.has(p)));
  const list = [...own];
  const read = [...entries(model, part)];
  for (const a of ancestors) {
    if (uncovered(model, a).length > 0) { skip(`the looks of an ancestor core's queries do not fully model (${a})`); continue; }
    const more = under(core, model, part, a);
    list.push(...more.contexts);
    read.push(...more.entries);
  }
  const tokens = tokensOf(core, read);
  const edges = new Set<number>();
  if (tokens.size > 0) for (const t of core.values(model)) if (tokens.has(t.path)) for (const { condition: c } of t.when) if (c.kind === "at") for (const px of [c.min, c.max]) if (px !== undefined) edges.add(px);
  const widths = edges.size === 0 ? [] : [0, ...edges].sort((a, b) => a - b);
  const seen = new Set<string>();
  const once = function* (c: PartContext): Generator<PartContext> { const key = contextText(c); if (!seen.has(key)) { seen.add(key); yield c; } };
  for (const look of list) {
    const modes = look.modes ?? {};
    const others = Object.entries(model.context.modes).filter(([m]) => !(m in modes)).flatMap(([m, info]) => (info.kind === "values" ? info.values.filter((v) => v !== info.default) : [true]).map((v) => ({ ...modes, [m]: v })));
    for (const m of [modes, ...others]) {
      yield* once({ ...look, modes: m });
      for (const width of widths) yield* once({ ...look, modes: m, width });
    }
  }
}
