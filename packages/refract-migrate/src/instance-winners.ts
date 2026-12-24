// The instance layers' winners (step 241, Q1358): where 0.1's cascade let a nested component's own base beat the parent's layer on it, and 0.2's does not. An instance part is the parent's part placed on a nested
// component's root (the map's `instances`): 0.1 printed two classes on one element, the parent's `.<parent>-<part>` and the child's `.<child>-root`, at equal specificity, so the one printed later won, and 0.1 printed the
// components in the theme's order. 0.2 prints the parent's instance layer after the child's base parts (ADR 0004), so the layer always wins. Listed, not converted: the author decides.
// Compared: the base declarations, and the same state or aria condition on both sides (a plain condition-less rule against a plain one; `hover` against `hover`). A state on one side only is not compared (the layer's
// state beats a plain child base in both versions; a child's state over a plain layer is not read here), nor an axis, `within`, `has`, `at`, `mode` or a pseudo-element, as `winners.ts` does.
import { canon } from "./passes/emit.js";
import { formatPath, isObj } from "./path.js";
import { rawValue, showValue } from "./winners.js";
import type { WinnerItem } from "./winners.js";
import type { Dict, PlanRule, WinnerPlan } from "./types.js";

const norm = (k: string): string => k.replace(/[-_]/g, "").toLowerCase();
/** The condition as compared: only state and aria keys (an empty one is the base); undefined for any other. */
function plain(cond: Dict): string | undefined {
  const keys = Object.keys(cond).filter((k) => cond[k] !== undefined && !(isObj(cond[k]) && Object.keys(cond[k] as Dict).length === 0));
  return keys.every((k) => k === "state" || k === "aria") ? canon(Object.fromEntries(keys.map((k) => [k, cond[k]]))) : undefined;
}
const condName = (cond: Dict): string => {
  const bits = [cond["state"], cond["aria"]].flatMap((x) => (x === undefined ? [] : Array.isArray(x) ? x : [x])).map((x) => (typeof x === "string" ? x : JSON.stringify(x)));
  return bits.length === 0 ? "the base" : bits.join(" + ");
};
/** The last declaration of each property among rules (a later rule of one class wins in it). */
function lastOf(rules: readonly PlanRule[]): Map<string, { value: unknown; rule: PlanRule; prop: string }> {
  const out = new Map<string, { value: unknown; rule: PlanRule; prop: string }>();
  for (const r of [...rules].sort((a, b) => a.idx - b.idx)) {
    for (const [prop, value] of Object.entries(r.css)) out.set(norm(prop), { value, rule: r, prop });
    for (const [prop, value] of Object.entries(r.vars)) out.set(`--${norm(prop)}`, { value, rule: r, prop: `--${prop}` });
  }
  return out;
}

export function instanceWinners(plans: readonly WinnerPlan[], raw: Dict): WinnerItem[] {
  const items: WinnerItem[] = [];
  const order = new Map(plans.map((p, i) => [p.component, i]));
  for (const plan of plans) {
    if (plan.skipped !== undefined || plan.instances === undefined) continue;
    for (const [part, childName] of Object.entries(plan.instances)) {
      const child = plans.find((p) => p.component === childName);
      if (child === undefined || child.skipped !== undefined) continue;
      // 0.1 printed the components in the theme's order: the child's base is later only when its component is
      if ((order.get(childName) ?? -1) <= (order.get(plan.component) ?? 0)) continue;
      const root = child.parts[0];
      const theirs = child.rules.filter((r) => r.part === root);
      const mine = plan.rules.filter((r) => r.part === part);
      const conds = new Map<string, Dict>();
      for (const r of mine) {
        const k = plain(r.cond);
        if (k !== undefined) conds.set(k, r.cond);
      }
      for (const [k, cond] of conds) {
        const layer = lastOf(mine.filter((r) => plain(r.cond) === k));
        const base = lastOf(theirs.filter((r) => plain(r.cond) === k));
        for (const [key, l] of layer) {
          const b = base.get(key);
          if (b === undefined || canon(b.value) === canon(l.value)) continue;
          const path = plan.single ? `components.${plan.component}` : `components.${plan.component}.parts.${part}`;
          const at = rawValue(raw, path, l.prop);
          if (at === undefined || canon(at.value) !== canon(l.value)) continue;
          const state = condName(cond);
          const v1 = showValue(b.value);
          const v2 = showValue(l.value);
          items.push({
            kind: "changed-winner",
            path,
            from: l.rule.from,
            what: `${l.prop} on ${part} (${state}): 0.1: ${v1} from ${childName}'s base (${formatPath(b.rule.from.map(String))}), later in 0.1's sheet than ${plan.component}'s layer; 0.2: ${v2} from ${plan.component}'s instance layer, which it prints after the base`,
            fix: `to keep 0.1's look, remove ${l.prop} from the instance layer (components.${plan.component}.parts.${part})`,
            sets: [state],
            longhands: [l.prop],
            entries: [`0.1 wins: ${childName} base (${formatPath(b.rule.from.map(String))}): ${b.prop}: ${v1}`, `0.2 wins: ${path}: ${l.prop}: ${v2}`],
          });
        }
      }
    }
  }
  return items;
}
