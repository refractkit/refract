// Core's `compose` (ADR 0001 decision 4 "Composition", ADR 0007 decision 5, ADR 0010 decisions 5 and 10; plan M1.T6.S2; spec 159 D2, D11): the model's rules with
// each `use` folded in, format-neutral, every adapter's input. Per part (and global element) that uses mixins: the composed list the build ordered (S0 §2,
// `composeEntries`): the mixins' contributions in `use` order, depth-first, then the part's own declarations, merged per condition by property (the later
// writer wins and takes the later place, so a later shorthand keeps an earlier longhand, D11); each declaration keeps its `source`, each rule its `use` as
// provenance. A used mixin's conditioned entry, which the model holds no part rule for (Q898), is a rule here, sorted in by the order pass. Other rules
// (mixins, structures, globals without `use`) are the model's. Owners in model order, each owner's rules by `order`.
import { composeEntries } from "./components.js";
import type { Entry } from "./components.js";
import { conditionKey } from "./condition.js";
import { orderContextOf, orderEntries, readForm, siteOrder } from "./order.js";
import type { OrderContext } from "./order.js";
import { bare } from "./paint.js";
import { placeOf, placeParts } from "./places.js";
import type { Placed } from "./places.js";
import { BANDS } from "./types.js";
import type { Rule, ThemeModel } from "./types.js";

const CACHE = new WeakMap<object, readonly Rule[]>();
/** Frozen through every object in it (the model's own parts already are). */
const freeze = <T>(x: T): T => {
  if (x !== null && typeof x === "object" && !Object.isFrozen(x)) {
    Object.freeze(x);
    for (const v of Object.values(x)) freeze(v);
  }
  return x;
};
const keyOf = (r: { owner: Rule["owner"]; part?: string }): string => `${r.owner.path}\u0000${r.part ?? ""}`;

/**
 * The model's rules with every part's (and global element's) `use` folded in. Cached per model; the result is frozen, deeply.
 * `use` on a rule is provenance: on a part's own rule the paths it writes (as in the model), on a rule that holds only a used mixin's conditioned entry
 * (no own rule) the mixins whose declarations it holds. @experimental
 */
export function compose(model: ThemeModel): readonly Rule[] {
  const hit = CACHE.get(model);
  if (hit !== undefined) return hit;
  const context = model.context;
  const groups = new Map<string, Rule[]>();
  // in place: a utility family's rules are one group of thousands
  for (const r of model.rules) {
    const list = groups.get(keyOf(r));
    if (list === undefined) groups.set(keyOf(r), [r]);
    else list.push(r);
  }
  const mixinOf = new Map(model.rules.filter((r) => r.owner.kind === "mixin").map((r) => [r.source, r.owner.path] as const));
  // the rules as lowered entries (the disabled negation the build added taken off: `placeParts` adds it again)
  const entries: Entry[] = model.rules
    .filter((r) => r.owner.kind === "mixin" || r.owner.kind === "part" || (r.owner.kind === "global" && groups.get(keyOf(r))!.some((x) => x.use)))
    .map((r) => ({ owner: r.owner, ...(r.part !== undefined && { part: r.part }), condition: bare(r.condition), declarations: r.declarations, ...(r.use && { use: r.use }), ...(r.sets && { sets: r.sets }), source: r.source }));
  const placed = placeParts(composeEntries(entries, {}, context, { siteOrder: siteOrder(context) }).composed, context);
  const parts = placed.filter((p) => p.owner.kind === "part");
  const placedBy = new Map(placed.map((p) => [keyOf(p), p] as const));
  let o: OrderContext | undefined;
  const out: Rule[] = [];
  for (const [k, rules] of groups) {
    const own = [...rules].sort((a, b) => a.order - b.order);
    const p = placedBy.get(k);
    if (p === undefined || !own.some((r) => r.use)) {
      for (const r of own) out.push(r);
      continue;
    }
    const byId = new Map(p.entries.map((e) => [e.identity, e] as const));
    const id = (r: Rule): string => conditionKey(bare(r.condition));
    // the mixins' declarations first (those the part's own declarations do not replace), then the part's own; a varying keeps its place among them
    const fold = (r: Rule): Rule => {
      const e = byId.get(id(r));
      const replaced = new Set([...r.declarations.map((d) => d.property), ...(r.varying ?? []).filter((v) => v.base !== undefined).map((v) => v.property)]);
      const mixed = (e?.declarations ?? []).filter((d) => !r.declarations.includes(d) && !replaced.has(d.property));
      if (mixed.length === 0) return r;
      return { ...r, declarations: [...mixed, ...r.declarations], ...(r.varying && { varying: r.varying.map((v) => ({ ...v, at: v.at + mixed.length })) }) };
    };
    const ids = new Set(own.map(id));
    if (p.entries.every((e) => ids.has(e.identity))) {
      out.push(...own.map(fold));
      continue;
    }
    // a used mixin's conditioned entries have no part rule (Q898): the composed list is sorted again, as the build sorted it
    const ownById = new Map(own.map((r) => [id(r), r] as const));
    const kept: Placed[] = own.filter((r) => !byId.has(id(r))).map((r) => ({ condition: r.condition, declarations: [], source: r.source, own: true, from: [], place: placeOf(bare(r.condition), context), identity: id(r) }));
    const { ordered } = orderEntries([...p.entries, ...kept], p.owner.path, p.owner.kind === "part" ? p.part : undefined, (o ??= orderContextOf(context)));
    for (const x of ordered) {
      const r = ownById.get(x.entry.identity);
      if (r !== undefined) {
        out.push({ ...fold(r), order: x.order, tier: x.tier });
        continue;
      }
      const e = x.entry;
      const use = [...new Set(e.from.map((s) => mixinOf.get(s)!))];
      out.push({
        owner: p.owner,
        ...(p.owner.kind === "part" && { part: p.part }),
        ...(use.length > 0 && { use }),
        condition: e.condition,
        band: BANDS[e.place.band]!,
        order: x.order,
        tier: x.tier,
        declarations: e.declarations,
        ...(e.negatesDisabled && { negatesDisabled: true as const }),
        ...(e.condition.within && p.owner.kind === "part" && { read: readForm(e.condition.within, p.owner.path, parts, o!) }),
        source: e.source,
      });
    }
  }
  const result = Object.freeze(out.map(freeze));
  CACHE.set(model, result);
  return result;
}
