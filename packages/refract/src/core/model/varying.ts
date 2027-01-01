// M1.T5.S8: mode-dependent part declarations (ADR 0003 decision 5). A part rule whose condition holds `mode` is folded into its carrier, the rule with the
// same condition without `mode`: each property it sets becomes a `Varying` on the carrier (one cell per mode combination), the carrier's own declaration of
// the property becomes the base, and the moded rules leave `model.rules`. A printer declares a generated variable on the carrier and the declaration reads it.
// Under a combination no cell covers, the value is what the part sets below the carrier (Q891): the carrier's own declaration; else, for a carrier with a
// condition, the carrier without its state, then the part's base condition (its variable when that varies, else its value or a used mixin's); else nothing
// (`unlisted`: the printer's leaf is `initial` and the declaration falls back to `revert-layer`, Q890).
import { globalHashes } from "../names/hash.js";
import { partVarName } from "../names/index.js";
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { formatPath } from "../schema/path.js";
import { canonicalize, conditionKey, conditionText } from "./condition.js";
import { BRAND_MODE } from "./brand-name.js";
import { overlaps } from "./longhands.js";
import { cmpTuple, keyTuple } from "./order.js";
import { bare } from "./paint.js";
import { placeOf, textOptions } from "./places.js";
import type { PlacedPart } from "./places.js";
import { cellAt } from "./varying-at.js";
import type { Condition, Context, Declaration, Expr, Rule, Varying } from "./types.js";

/** `revert-layer` as a mode's whole value: a variable can't hold it (the variable itself would revert), so nothing is listed there and the declaration falls back to it. */
const isUnset = (e: Expr): boolean => e.kind === "literal" && JSON.stringify(e.value).includes(':"revert-layer"');
/** Whether two conditions can hold on one element: neither fixes an axis to another value, nor another box. */
const together = (a: Condition, b: Condition): boolean => (a.pseudo ?? "") === (b.pseudo ?? "") && Object.entries(a.axis ?? {}).every(([x, v]) => (b.axis?.[x] ?? v) === v);

const msg = (code: Code, path: string, problem: string, fix: string): Message => ({ code, level: CODES[code].level, path, problem, fix });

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
    // a mode nothing declares is the registry check's error (build.mode-unknown): it adds no combination here
    const info = context.modes[m];
    if (info === undefined) continue;
    const values: (string | boolean)[] = info.kind === "values" ? [...info.values] : [true, false];
    out = out.flatMap((c) => values.map((v) => ({ ...c, [m]: v })));
  }
  return out;
}

/** The cell in force under a full combination: the covering cell with the most modes; `undefined` when none, `"gap"` when two cover on different modes and none narrower (core's overlap error). */
export { cellAt, varyingAt } from "./varying-at.js";

/** `composed`: the parts' composed entries, a used mixin's own conditions among them; without it only what a mixin says without a condition is seen. */
export function varyingRules(rules: readonly Rule[], context: Context, composed: readonly PlacedPart[] = []): { rules: Rule[]; messages: Message[] } {
  const messages: Message[] = [];
  const order = (m: string): number => context.modes[m]?.order ?? 0;
  const byPart = new Map<string, Rule[]>();
  for (const r of rules) {
    if (r.owner.kind !== "part" && r.owner.kind !== "global") continue;
    const k = `${r.owner.path}\u0000${r.part}`;
    byPart.set(k, [...(byPart.get(k) ?? []), r]);
  }
  // a mixin's unconditioned declarations, its own used mixins' first (depth-first, as composeEntries folds them)
  const mixinBase = (path: string, depth = 0): readonly Declaration[] =>
    depth > 8 ? [] : rules.filter((r) => r.owner.kind === "mixin" && r.owner.path === path && Object.keys(r.condition).length === 0).flatMap((r) => [...(r.use ?? []).flatMap((u) => mixinBase(u, depth + 1)), ...r.declarations]);
  // a global element's mode variable is named by the hash of its selector key (ADR 0002 decision 13, C27–C29)
  const keyOf = (path: string): string => path.replace(/^globals\.elements\./, "");
  const globalKeys = [...new Set(rules.filter((r) => r.owner.kind === "global" && r.condition.mode !== undefined).map((r) => keyOf(r.owner.path)))];
  const hashed = globalHashes(globalKeys);
  for (const [a, b] of hashed.collisions) messages.push(msg("name.hash-collision", formatPath(["globals", "elements", a]), `the selectors ${JSON.stringify(a)} and ${JSON.stringify(b)} hash to the same 12 characters, so their mode variables would be one name`, "change one of the selectors (add a harmless difference such as a space or another item)"));
  // C29: a name takes a longer hash only when another selector's hash starts alike; the report says which (goal 6)
  const longer = [...hashed.hashes].filter(([, h]) => h.length > 5).map(([k]) => k);
  if (longer.length > 0) messages.push(msg("name.hash-lengthened", formatPath(["globals", "elements", longer[0]!]), `${longer.length} global element${longer.length === 1 ? "" : "s"} (${longer.map((k) => JSON.stringify(k)).join(", ")}) take${longer.length === 1 ? "s" : ""} a longer hash in the mode variable's name, because another selector's hash starts with the same 5 characters`, "none needed: the name changes again only when one of these selectors changes or the clashing one goes"));
  const replaced = new Map<Rule, Rule | null>();
  const made: Rule[] = [];
  const perPart: string[] = [];
  // a mixin's moded entry: not built yet (its using parts' carriers need the composed list); skipped
  for (const r of rules)
    if (r.owner.kind === "mixin" && r.condition.mode !== undefined) {
      messages.push(msg("build.not-yet", r.source, "a mode condition in a mixin is not supported yet", "move the mode condition to the part of the component that uses the mixin, or keep it: it is skipped until then"));
      replaced.set(r, null);
    }
  const entriesOf = new Map<string, PlacedPart["entries"]>(composed.map((p) => [`${p.owner.path}\u0000${p.part}`, p.entries.filter((e) => e.condition.mode === undefined)] as const));
  for (const [partKey, list] of byPart) {
    const moded = list.filter((r) => r.condition.mode !== undefined);
    if (moded.length === 0) continue;
    const folded = new Map((entriesOf.get(partKey) ?? []).map((e) => [conditionKey(bare(e.condition)), e] as const));
    /** What the part's mixins say of a property at a condition, where its own rule there doesn't. */
    const mixed = (k: string, r: Rule | undefined, property: string): Expr | undefined => (folded.get(k)?.declarations ?? (r?.use ?? []).flatMap((u) => mixinBase(u))).filter((d) => d.property === property).pop()?.value;
    const first = list[0]!;
    const isGlobal = first.owner.kind === "global";
    const component = isGlobal ? "" : first.owner.path.slice("components.".length);
    const part = first.part ?? "root";
    const hash = isGlobal ? hashed.hashes.get(keyOf(first.owner.path)) : undefined;
    const where = isGlobal ? formatPath(["globals", "elements", keyOf(first.owner.path)]) : `${first.owner.path}.${part}`;
    const what = isGlobal ? "element" : "part";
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
        const cells = ms.flatMap((r) => r.declarations.filter((d) => d.property === property).map((d) => ({ mode: r.condition.mode!, value: d.value, source: d.source, ...(isUnset(d.value) && { unset: true as const }) })));
        const modes = [...new Set(cells.flatMap((c) => Object.keys(c.mode)))].sort((a, b) => order(a) - order(b));
        const baseAt = original.findIndex((d) => d.property === property);
        let base: Expr | undefined = baseAt >= 0 ? original[baseAt]!.value : undefined;
        if (baseAt >= 0) removed.add(baseAt);
        let fallback: string | undefined;
        let unlistedBelow = false;
        // a used mixin's declaration of the property at the carrier itself is its base (step 161 H1): the part sets it there, below the mode cells
        base ??= mixed(k, own, property);
        if (base === undefined)
          for (const l of lower) {
            const v = done.get(l)?.find((x) => x.property === property);
            if (v !== undefined) {
              fallback = v.suffix;
              unlistedBelow = v.unlisted === true;
              break;
            }
            const r = plainAt(l);
            base = r?.declarations.find((x) => x.property === property)?.value ?? mixed(l, r, property);
            if (base !== undefined) break;
          }
        const at = combos(modes, context).map((c) => cellAt(cells, c));
        // under an uncovered value the property is what the base says, else `revert-layer`: not what another rule below this one says (a breakpoint, another axis), nor a shorthand of it. A theme's own mode is warned; a brand
        // would change the theme itself, so it is refused
        if (baseAt < 0 && at.includes(undefined)) {
          const says = (r: Rule): string[] => [...(r.use ?? []).flatMap((u) => mixinBase(u)), ...r.declarations, ...(r.varying ?? [])].map((d) => d.property);
          // the entries only a mixin of the part writes
          const here = { condition, place: placeOf(condition, context) };
          const mixins = [...folded].filter(([rk, e]) => rk !== k && !lower.includes(rk) && plainAt(rk) === undefined && Object.keys(condition).length > 0 && together(e.condition, condition) && cmpTuple(keyTuple(e), keyTuple(here)) < 0 && e.place.band === here.place.band && e.place.layer === here.place.layer).map(([, e]) => e);
          const hidden = [...mixins.filter((e) => e.declarations.some((d) => overlaps(d.property, property))).map((e): Rule => ({ ...lead, use: [], condition: bare(e.condition), declarations: e.declarations })), ...list.filter((r) => {
            const rk = conditionKey(r.condition);
            if (r.condition.mode !== undefined || !together(r.condition, condition) || !says(r).some((p) => overlaps(p, property))) return false;
            return rk === k || lower.includes(rk) ? !says(r).includes(property) : Object.keys(condition).length > 0 && (own ?? lead).order > r.order;
          })];
          if (hidden.length > 0) {
            const spot = suffix === "" ? "" : ` at ${suffix}`;
            const brand = modes.includes(BRAND_MODE) && cells.every((c) => c.mode[BRAND_MODE] !== undefined);
            const over = [...new Set(hidden.flatMap((r) => says(r).filter((p) => overlaps(p, property)).map((p) => (conditionKey(r.condition) === k ? p : `${p}${Object.keys(r.condition).length > 0 ? ` at ${nameSuffix(r.condition, context, component)}` : ""}`))))].join(", ");
            messages.push(
              msg(
                brand ? "merge.scoped-structure" : "cascade.mode-hides",
                cells[0]!.source,
                `${where} sets ${property}${spot} under some values of ${modes.join(", ")} only, and under the others that hides ${over}`,
                brand ? `write ${property}${spot} in the parent too, with the value it has there` : `set ${property}${spot} without a mode too, with the value it should have under the others`,
              ),
            );
          }
        }
        const unlisted = (base === undefined && fallback === undefined && at.includes(undefined)) || (fallback !== undefined && unlistedBelow && at.includes(undefined)) || cells.some((c) => c.unset);
        if (unlisted && base === undefined && fallback === undefined && at.includes(undefined))
          messages.push(msg("cascade.mode-unlisted", cells[0]!.source, `${where} sets ${property} under some values of ${modes.join(", ")} only, and nothing below sets it: under the others it falls back to what lower layers set (revert-layer)${isGlobal ? "; other globals.elements entries that match the same element in this layer are dropped too" : ""}`, `set ${property} on the ${what} without a mode for the other values, or list every value`));
        const name = hash !== undefined ? partVarName("g", hash, varyingName(property), suffix === "" ? {} : { condition: suffix }) : partVarName(component, part, varyingName(property), suffix === "" ? {} : { condition: suffix });
        const clash = names.get(name);
        if (clash !== undefined && clash !== property)
          messages.push(msg("cascade.mode-name-clash", cells[0]!.source, `${where}: ${property} and ${clash} vary by mode and generate one variable name (${name})`, "rename the component variable, or the breakpoint or axis value in the condition"));
        names.set(name, property);
        const firstAt = Math.min(...ms.map((r) => r.declarations.findIndex((d) => d.property === property)).filter((i) => i >= 0));
        pending.push({ property, suffix, modes, cells, ...(hash !== undefined && { hash }), ...(base !== undefined && { base }), ...(fallback !== undefined && { fallback }), ...(unlisted && { unlisted: true as const }), baseAt, firstAt });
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
            ...(lead.part !== undefined && { part: lead.part }),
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
      // a global element's rules print in the order they sit in: the carrier takes the place of its first moded rule
      else if (isGlobal) replaced.set(ms[0]!, carrier);
      else made.push(carrier);
      for (const m of ms) if (replaced.get(m) === undefined) replaced.set(m, null);
    }
    perPart.push(`${where} (${count})`);
  }
  const out: Rule[] = [];
  for (const r of rules) {
    const x = replaced.get(r);
    if (x !== null) out.push(x ?? r);
  }
  out.push(...made);
  const total = perPart.reduce((n, p) => n + Number(/\((\d+)\)$/.exec(p)![1]), 0);
  const noun = perPart.some((p) => p.startsWith("globals")) ? (perPart.every((p) => p.startsWith("globals")) ? "element" : "part or element") : "part";
  if (total > 0)
    messages.push(msg("cascade.mode-expression", "components", `${total} ${noun} declaration${total === 1 ? " varies" : "s vary"} by mode and print${total === 1 ? "s" : ""} as toggle expressions; per ${noun === "part" ? "part" : "owner"}: ${perPart.join(", ")}`, "none needed: a mode flip re-evaluates these on every element of those parts (the cost of a declaration that varies by mode)"));
  return { rules: out, messages };
}
