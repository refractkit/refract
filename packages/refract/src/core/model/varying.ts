// M1.T5.S8: mode-dependent part declarations (ADR 0003 decision 5). A part rule whose condition holds `mode` is folded into its carrier, the rule with the
// same condition without `mode`: each property it sets becomes a `Varying` on the carrier (one cell per mode combination), the carrier's own declaration of
// the property becomes the base, and the moded rules leave `model.rules`. A printer declares a generated variable on the carrier and the declaration reads it.
// Under a combination no cell covers, the value is what the part sets below the carrier (Q891): the carrier's own declaration; else, for a carrier with a
// condition, the carrier without its state, then the part's base condition (its variable when that varies, else its value or a used mixin's); else nothing
// (`unlisted`: the printer's leaf is `initial` and the declaration falls back to `revert-layer`, Q890).
import { partVarName } from "../names/index.js";
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { canonicalize, conditionKey, conditionText } from "./condition.js";
import { textOptions } from "./places.js";
import type { Condition, Context, Declaration, Expr, Rule, Varying, VaryingLeaf } from "./types.js";

const msg = (code: Code, path: string, problem: string, fix: string): Message => ({ code, level: CODES[code].level, path, problem, fix });
type Combo = Readonly<Record<string, string | true>>;

const without = (c: Condition, key: "mode" | "state"): Condition => {
  const { [key]: _x, ...rest } = c;
  return canonicalize(rest);
};
/** A condition's C13 short string for a generated name (`partVarName` makes it name-safe); empty for the base. */
export function nameSuffix(c: Condition, context: Context, component: string): string {
  return Object.keys(c).length === 0 ? "" : conditionText(c, textOptions(context, component));
}
/** The name segment of a varying property: a CSS property as written, a component variable's name, a mixin variable as `<mixin>-<name>`. */
export const varyingName = (property: string): string => {
  if (!property.startsWith("--")) return property;
  const p = property.slice(2).split(".");
  return p[1] === "mixins" ? `${p[2]}-${p.slice(3).join("-")}` : p.slice(2).join("-");
};
/** Every combination of the modes' values (an on/off mode is `true` or off, written `false` here). */
function combos(modes: readonly string[], context: Context): Record<string, string | boolean>[] {
  let out: Record<string, string | boolean>[] = [{}];
  for (const m of modes) {
    const info = context.modes[m]!;
    const values: (string | boolean)[] = info.kind === "values" ? [...info.values] : [true, false];
    out = out.flatMap((c) => values.map((v) => ({ ...c, [m]: v })));
  }
  return out;
}
const covers = (cell: Combo, combo: Readonly<Record<string, string | boolean>>): boolean => Object.entries(cell).every(([m, v]) => combo[m] === v);

/** The cell in force under a full combination: the covering cell with the most modes; `undefined` when none, `"gap"` when two cover on different modes and none narrower (core's overlap error, S0 §4.4). */
export function cellAt<T extends { readonly mode: Combo }>(cells: readonly T[], combo: Readonly<Record<string, string | boolean>>): T | undefined | "gap" {
  const on = cells.filter((c) => covers(c.mode, combo));
  if (on.length === 0) return undefined;
  const most = Math.max(...on.map((c) => Object.keys(c.mode).length));
  const top = on.filter((c) => Object.keys(c.mode).length === most);
  return top.length === 1 ? top[0] : "gap";
}
export function varyingAt(v: Varying, combo: Readonly<Record<string, string | boolean>>): VaryingLeaf {
  const cell = cellAt(v.cells, combo);
  if (cell !== undefined && cell !== "gap") return { kind: "value", value: cell.value };
  if (cell === "gap") return { kind: "value", value: v.cells.find((c) => covers(c.mode, combo))!.value };
  if (v.base !== undefined) return { kind: "value", value: v.base };
  if (v.fallback !== undefined) return { kind: "fallback", suffix: v.fallback };
  return { kind: "unlisted" };
}

export function varyingRules(rules: readonly Rule[], context: Context): { rules: Rule[]; messages: Message[] } {
  const messages: Message[] = [];
  const order = (m: string): number => context.modes[m]?.order ?? 0;
  const byPart = new Map<string, Rule[]>();
  for (const r of rules) {
    if (r.owner.kind !== "part") continue;
    const k = `${r.owner.path}\u0000${r.part}`;
    byPart.set(k, [...(byPart.get(k) ?? []), r]);
  }
  const mixinBase = (path: string): readonly Declaration[] => rules.filter((r) => r.owner.kind === "mixin" && r.owner.path === path && Object.keys(r.condition).length === 0).flatMap((r) => r.declarations);
  const replaced = new Map<Rule, Rule | null>();
  const made: Rule[] = [];
  const perPart: string[] = [];
  // a mixin's moded entry: not built yet (its using parts' carriers need the composed list); skipped
  for (const r of rules)
    if (r.owner.kind === "mixin" && r.condition.mode !== undefined) {
      messages.push(msg("build.not-yet", r.source, "a mode condition in a mixin is not supported yet (arrives with the composed carriers, a T5 follow-up)", "put the mode entry on the part, or keep it: it is skipped until then"));
      replaced.set(r, null);
    }
  for (const list of byPart.values()) {
    const moded = list.filter((r) => r.condition.mode !== undefined);
    if (moded.length === 0) continue;
    const first = list[0]!;
    const component = first.owner.path.slice("components.".length);
    const part = first.part ?? "root";
    const groups = new Map<string, { condition: Condition; rules: Rule[] }>();
    for (const r of moded) {
      const c = without(r.condition, "mode");
      const k = conditionKey(c);
      groups.set(k, { condition: c, rules: [...(groups.get(k)?.rules ?? []), r] });
    }
    // fewer keys first: a lower carrier's varying is known when a carrier above reads it
    const ordered = [...groups.entries()].sort((a, b) => Object.keys(a[1].condition).length - Object.keys(b[1].condition).length);
    const done = new Map<string, readonly Varying[]>();
    const plainAt = (k: string): Rule | undefined => list.find((r) => r.condition.mode === undefined && conditionKey(r.condition) === k);
    const names = new Map<string, string>();
    let count = 0;
    for (const [k, { condition, rules: ms }] of ordered) {
      const own = plainAt(k);
      const lead = ms[0]!;
      const suffix = nameSuffix(condition, context, component);
      const original = [...(own?.declarations ?? [])];
      const removed = new Set<number>();
      const lower = [...(condition.state !== undefined ? [conditionKey(without(condition, "state"))] : []), ...(Object.keys(condition).length > 0 ? [conditionKey({})] : [])].filter((x, i, a) => x !== k && a.indexOf(x) === i);
      const props = [...new Set(ms.flatMap((r) => r.declarations.map((d) => d.property)))];
      const pending: (Omit<Varying, "at"> & { baseAt: number; firstAt: number })[] = [];
      for (const property of props) {
        const cells = ms.flatMap((r) => r.declarations.filter((d) => d.property === property).map((d) => ({ mode: r.condition.mode!, value: d.value, source: d.source })));
        const modes = [...new Set(cells.flatMap((c) => Object.keys(c.mode)))].sort((a, b) => order(a) - order(b));
        const baseAt = original.findIndex((d) => d.property === property);
        let base: Expr | undefined = baseAt >= 0 ? original[baseAt]!.value : undefined;
        if (baseAt >= 0) removed.add(baseAt);
        let fallback: string | undefined;
        let unlistedBelow = false;
        if (base === undefined)
          for (const l of lower) {
            const v = done.get(l)?.find((x) => x.property === property);
            if (v !== undefined) {
              fallback = v.suffix;
              unlistedBelow = v.unlisted === true;
              break;
            }
            const r = plainAt(l);
            const d = r?.declarations.find((x) => x.property === property) ?? (r?.use ?? []).flatMap(mixinBase).find((x) => x.property === property);
            if (d !== undefined) {
              base = d.value;
              break;
            }
          }
        const at = combos(modes, context).map((c) => cellAt(cells, c));
        const unlisted = (base === undefined && fallback === undefined && at.includes(undefined)) || (fallback !== undefined && unlistedBelow && at.includes(undefined));
        if (unlisted && base === undefined && fallback === undefined)
          messages.push(msg("cascade.mode-unlisted", cells[0]!.source, `${first.owner.path}.${part} sets ${property} under some values of ${modes.join(", ")} only, and nothing below sets it: under the others it falls back to what lower layers set (revert-layer)`, `set ${property} on the part without a mode for the other values, or list every value`));
        const name = partVarName(component, part, varyingName(property), suffix === "" ? {} : { condition: suffix });
        const clash = names.get(name);
        if (clash !== undefined && clash !== property)
          messages.push(msg("cascade.mode-name-clash", cells[0]!.source, `${first.owner.path}.${part}: ${property} and ${clash} vary by mode and generate one variable name (${name})`, "rename the component variable, or the breakpoint or axis value in the condition"));
        names.set(name, property);
        const firstAt = Math.min(...ms.map((r) => r.declarations.findIndex((d) => d.property === property)).filter((i) => i >= 0));
        pending.push({ property, suffix, modes, cells, ...(base !== undefined && { base }), ...(fallback !== undefined && { fallback }), ...(unlisted && { unlisted: true as const }), baseAt, firstAt });
        count++;
      }
      // a pair prints where its base declaration was (counted in the declarations that stay), the others after them all in entry order; pairs keep declaration order
      const declarations = original.filter((_, i) => !removed.has(i));
      const kept = (i: number): number => [...Array(i).keys()].filter((j) => !removed.has(j)).length;
      const varying: Varying[] = pending
        .sort((a, b) => (a.baseAt < 0 ? Infinity : a.baseAt) - (b.baseAt < 0 ? Infinity : b.baseAt) || a.firstAt - b.firstAt)
        .map(({ baseAt, firstAt: _f, ...v }) => ({ ...v, at: baseAt >= 0 ? kept(baseAt) : declarations.length }));
      done.set(k, varying);
      const carrier: Rule = own
        ? { ...own, declarations, varying }
        : {
            owner: lead.owner,
            part: lead.part!,
            ...(lead.use && { use: lead.use }),
            condition,
            band: lead.band,
            order: lead.order,
            tier: lead.tier,
            declarations,
            ...(lead.negatesDisabled && { negatesDisabled: true as const }),
            ...(lead.read && { read: lead.read }),
            varying,
            source: lead.source,
          };
      if (own) replaced.set(own, carrier);
      else made.push(carrier);
      for (const m of ms) replaced.set(m, null);
    }
    perPart.push(`${first.owner.path}.${part} (${count})`);
  }
  const out: Rule[] = [];
  for (const r of rules) {
    const x = replaced.get(r);
    if (x !== null) out.push(x ?? r);
  }
  out.push(...made);
  const total = perPart.reduce((n, p) => n + Number(/\((\d+)\)$/.exec(p)![1]), 0);
  if (total > 0)
    messages.push(msg("cascade.mode-expression", "components", `${total} part declaration${total === 1 ? " varies" : "s vary"} by mode and print${total === 1 ? "s" : ""} as toggle expressions; per part: ${perPart.join(", ")}`, "none needed: a mode flip re-evaluates these on every element of those parts (ADR 0003 decision 5's cost)"));
  return { rules: out, messages };
}
