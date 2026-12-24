// The instance layers' winners (steps 241, Q1358, Q1360): where 0.1's cascade let a nested component's own root rules beat the parent's layer on it, and 0.2's does not. An instance part is the parent's part placed on a
// nested component's root (the map's `instances`): 0.1 printed two classes on one element, the parent's `.<parent>-<part>` and the child's `.<child>-root`; the rule with more specificity won, then the one printed
// later, and 0.1 printed the components in the theme's order. 0.2 prints the parent's instance layer after the child's parts within each band (`base.instances` after `base.parts`, `interactive.instances` after `interactive.parts`), every condition inside `:where()`, so in one band the layer wins. Listed, not converted.
// Compared, one config at a time (a state both sides read, the layer's axis values, the child's axis values on its root): the declarations of the rules that hold on both sides, merged by core's `mergeEntries` (so a
// shorthand and a longhand meet), in 0.1's order and in 0.2's (the child's rules, then the layer's). An item is listed where a child rule won in 0.1 and a layer rule wins in 0.2 with another value.
// Not compared, counted in one `check` line per instance part: a pair of rules that read different states on the two sides (they agree: a state over a plain base wins in both versions, 0.1 by specificity and 0.2 by its later
// band, `interactive.*` after `base.*`, whichever side holds the state; two different states are counted, not listed), a rule that reads `within`, `has`, `at`, `mode` or `env`, and a declaration the written
// theme does not hold as 0.1 had it (edited or moved: it cannot be located).
import { mergeEntries } from "@theme-registry/refract/query";
import { canon } from "./passes/emit.js";
import { formatPath, isObj } from "./path.js";
import { fake, likeProp, normalize, showValue } from "./winner-values.js";
import type { WinnerItem } from "./winners.js";
import type { Dict, PlanRule, WinnerPlan } from "./types.js";

const list = (v: unknown): unknown[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const has = (v: unknown): boolean => v !== undefined && !(isObj(v) && Object.keys(v).length === 0);
/** What a rule reads of state and aria, as one key ("" for none); OTHER when it reads anything but axis, state and aria. */
const OTHER = "\u0000";
function stateKey(cond: Dict): string {
  if (Object.keys(cond).some((k) => has(cond[k]) && !["axis", "state", "aria"].includes(k))) return OTHER;
  return has(cond["state"]) || has(cond["aria"]) ? canon({ state: cond["state"], aria: cond["aria"] }) : "";
}
const stateName = (cond: Dict): string => [...list(cond["state"]), ...list(cond["aria"])].map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" + ");
const axisOf = (cond: Dict): Record<string, unknown> => (isObj(cond["axis"]) ? cond["axis"] : {});
const axisText = (a: Record<string, unknown>): string[] => Object.entries(a).map(([k, v]) => (v === true ? k : `${k}=${String(v)}`));

interface R {
  side: "L" | "C";
  rule: PlanRule;
  state: string;
  spec: number;
  /** The component's place in 0.1's order. */
  at: number;
}
const propOfSource = (s: string): string => s.split("|").slice(1).join("|");
const declsOf = (r: PlanRule): [string, unknown][] => [...Object.entries(r.css), ...Object.entries(r.vars).map(([k, v]) => [`--${k}`, v] as [string, unknown])];
const valueOf = (r: PlanRule, prop: string): unknown => (prop.startsWith("--") ? r.vars[prop.slice(2)] : r.css[prop]);

/** Whether a node of the written theme (below its `parts`) declares `prop` as `value`, in a css or vars block, a state or a `when` entry. */
function declares(node: unknown, prop: string, value: unknown, top = true): boolean {
  if (Array.isArray(node)) return node.some((x) => declares(x, prop, value, false));
  if (!isObj(node)) return false;
  for (const [k, v] of Object.entries(node)) {
    if (top && k === "parts") continue;
    if ((k === "css" || k === "vars") && isObj(v) && Object.entries(v).some(([p, x]) => normalize(k === "vars" ? `--${p}` : p) === normalize(prop) && canon(x) === canon(value))) return true;
    if (declares(v, prop, value, false)) return true;
  }
  return false;
}

interface Found {
  c: { rule: PlanRule; prop: string; value: unknown };
  l: { rule: PlanRule; prop: string; value: unknown };
  longhands: Set<string>;
  configs: Set<string>;
}

export function instanceWinners(plans: readonly WinnerPlan[], raw: Dict, model: unknown): WinnerItem[] {
  const items: WinnerItem[] = [];
  const order = new Map(plans.map((p, i) => [p.component, i]));
  const components = isObj(raw["components"]) ? raw["components"] : {};
  for (const plan of plans) {
    if (plan.skipped !== undefined || plan.instances === undefined) continue;
    for (const [part, childName] of Object.entries(plan.instances)) {
      const child = plans.find((p) => p.component === childName);
      if (child === undefined || child.skipped !== undefined || !child.parts.includes("root")) continue;
      const pRaw = components[plan.component];
      const lNode = !isObj(pRaw) ? undefined : plan.single ? pRaw : isObj(pRaw["parts"]) ? pRaw["parts"][part] : undefined;
      const cRaw = components[childName];
      const cNodes = isObj(cRaw) ? [cRaw, ...(isObj(cRaw["parts"]) && isObj(cRaw["parts"]["root"]) ? [cRaw["parts"]["root"]] : [])] : [];
      if (lNode === undefined || cNodes.length === 0) continue;
      const q = plan.single ? plan.component : `${plan.component}.${part}`;
      const mk = (side: "L" | "C", rule: PlanRule, comp: string): R => {
        const state = stateKey(rule.cond);
        return { side, rule, state, spec: 10 + 10 * (list(rule.cond["state"]).length + list(rule.cond["aria"]).length), at: order.get(comp) ?? 0 };
      };
      const layer = plan.rules.filter((r) => r.part === part).map((r) => mk("L", r, plan.component));
      const base = child.rules.filter((r) => r.part === "root").map((r) => mk("C", r, childName));
      // the pairs of rules that set one property and are not compared
      let differ = 0;
      let other = 0;
      for (const a of layer)
        for (const b of base) {
          if (!declsOf(a.rule).some(([p]) => declsOf(b.rule).some(([p2]) => likeProp(p, p2) || likeProp(p2, p)))) continue;
          if (a.state === OTHER || b.state === OTHER) other++;
          else if (a.state !== b.state) differ++;
        }
      const comparable = [...layer, ...base].filter((r) => r.state !== OTHER);
      const shared = new Set(layer.filter((r) => r.state !== "" && r.state !== OTHER && base.some((b) => b.state === r.state)).map((r) => r.state));
      const axesOf = (side: "L" | "C"): Record<string, unknown>[] => {
        const seen = new Map<string, Record<string, unknown>>([["{}", {}]]);
        for (const r of comparable) if (r.side === side && Object.keys(axisOf(r.rule.cond)).length > 0) seen.set(canon(axisOf(r.rule.cond)), axisOf(r.rule.cond));
        return [...seen.values()];
      };
      const holds = (r: R, S: string, aL: Record<string, unknown>, aC: Record<string, unknown>): boolean => {
        if (r.state !== "" && r.state !== S) return false;
        const p = r.side === "L" ? plan : child;
        const given = r.side === "L" ? aL : aC;
        return Object.entries(axisOf(r.rule.cond)).every(([a, v]) => String(given[a] ?? p.axes[a]?.default ?? "false") === String(v));
      };
      const found = new Map<string, Found>();
      const lost = new Set<string>();
      const located = new Map<string, boolean>();
      const isLocated = (r: R, prop: string, value: unknown): boolean => {
        const key = `${r.side}${r.rule.idx}|${prop}`;
        let ok = located.get(key);
        if (ok === undefined) located.set(key, (ok = r.side === "L" ? declares(lNode, prop, value) : cNodes.some((n) => declares(n, prop, value))));
        return ok;
      };
      const group = (r: R): number => (r.state === "" ? 0 : 1);
      const o1 = (r: R): number[] => [r.spec, r.at, group(r), r.rule.order ?? -1, r.rule.order2 ?? -1, r.rule.idx];
      const o2 = (r: R): number[] => [r.side === "C" ? 0 : 1, group(r), r.rule.order ?? -1, r.rule.order2 ?? -1, r.rule.idx];
      for (const S of ["", ...shared])
        for (const aL of axesOf("L"))
          for (const aC of axesOf("C")) {
            const holding = comparable.filter((r) => holds(r, S, aL, aC));
            if (!holding.some((r) => r.side === "L") || !holding.some((r) => r.side === "C")) continue;
            const feed = (f: (r: R) => number[]) =>
              [...holding]
                .sort((x, y) => {
                  const [a, b] = [f(x), f(y)];
                  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
                  return 0;
                })
                .flatMap((r) => declsOf(r.rule).map(([p, v]) => fake(`${r.side}${r.rule.idx}|${p}`, p, v)));
            let w1: Map<string, { source: string }>;
            let w2: Map<string, { source: string }>;
            try {
              w1 = mergeEntries(model as never, q, feed(o1), {});
              w2 = mergeEntries(model as never, q, feed(o2), {});
            } catch {
              continue;
            }
            const pick = (src: string): { r: R; prop: string } => {
              const [head, ...rest] = src.split("|");
              return { r: holding.find((x) => x.side === head![0] && x.rule.idx === Number(head!.slice(1)))!, prop: rest.join("|") };
            };
            const text = [S === "" ? "" : stateName(comparable.find((r) => r.state === S)!.rule.cond), ...axisText(aL).map((t) => `${plan.component}: ${t}`), ...axisText(aC).map((t) => `${childName}: ${t}`)].filter((x) => x !== "").join(" + ") || "no state";
            for (const l of new Set([...w1.keys(), ...w2.keys()])) {
              // a shorthand against a longhand: the two sides keep other longhands (`padding` against `paddingInline`), so a side without the key takes the other side's related winner
              const near = (m: Map<string, { source: string }>, of: { source: string }, side: "L" | "C"): { source: string } | undefined => [...m.values()].find((e) => e.source[0] === side && (likeProp(propOfSource(e.source), propOfSource(of.source)) || likeProp(propOfSource(of.source), propOfSource(e.source))));
              let a = w1.get(l);
              let b = w2.get(l);
              if (a === undefined && b !== undefined) a = near(w1, b, "C");
              if (b === undefined && a !== undefined) b = near(w2, a, "L");
              if (a === undefined || b === undefined) continue;
              const [x, y] = [pick(a.source), pick(b.source)];
              if (x.r.side !== "C" || y.r.side !== "L") continue;
              const [v1, v2] = [valueOf(x.r.rule, x.prop), valueOf(y.r.rule, y.prop)];
              if (canon(v1) === canon(v2)) continue;
              const id = `${a.source}|${b.source}`;
              if (!isLocated(x.r, x.prop, v1) || !isLocated(y.r, y.prop, v2)) {
                lost.add(id);
                continue;
              }
              const f = found.get(id) ?? { c: { rule: x.r.rule, prop: x.prop, value: v1 }, l: { rule: y.r.rule, prop: y.prop, value: v2 }, longhands: new Set<string>(), configs: new Set<string>() };
              f.longhands.add(l);
              f.configs.add(text);
              found.set(id, f);
            }
          }
      const path = plan.single ? `components.${plan.component}` : `components.${plan.component}.parts.${part}`;
      const where = (r: PlanRule): string => [stateName(r.cond), ...axisText(axisOf(r.cond))].filter((x) => x !== "").join(" + ") || "base";
      for (const f of found.values()) {
        const props = [...f.longhands].join(", ");
        const [v1, v2] = [showValue(f.c.value), showValue(f.l.value)];
        const sets = [...f.configs];
        const from1 = formatPath(f.c.rule.from.map(String));
        items.push({
          kind: "changed-winner",
          path,
          from: f.l.rule.from,
          what: `${props} on ${part} when ${sets[0]}${sets.length > 1 ? ` (also when ${sets.slice(1, 4).join("; ")}${sets.length > 4 ? `; and ${sets.length - 4} more` : ""})` : ""}: 0.1: ${v1} from ${childName}'s ${where(f.c.rule)} (${from1}; 0.2 path components.${childName}), later in 0.1's sheet than ${plan.component}'s layer; 0.2: ${v2} from ${plan.component}'s instance layer (${where(f.l.rule)}), which it prints after the base`,
          fix: `to keep 0.1's look, remove ${props} from the instance layer (${path}), from its base css and from every state or when entry that sets it`,
          sets,
          longhands: [...f.longhands],
          entries: [`0.1 wins: ${childName} ${where(f.c.rule)} (${from1}): ${f.c.prop}: ${v1}`, `0.2 wins: ${path} (${where(f.l.rule)}): ${f.l.prop}: ${v2}`],
        });
      }
      const bits = [
        ...(differ > 0 ? [`${differ} pair${differ === 1 ? "" : "s"} of rules that read different states on the two sides (a state over a plain base wins in both versions; two different states are not compared)`] : []),
        ...(other > 0 ? [`${other} pair${other === 1 ? "" : "s"} where a rule reads within, has, at, mode or env`] : []),
        ...(lost.size > 0 ? [`${lost.size} winning declaration${lost.size === 1 ? "" : "s"} the written theme does not hold as 0.1 had it (edited or moved)`] : []),
      ];
      if (bits.length > 0)
        items.push({ kind: "check", path, from: layer[0]?.rule.from ?? ["components", "recipes", plan.component], what: `${q}: the instance layer on ${childName}'s root: ${bits.join("; ")}: not compared`, fix: `check by hand which one wins on a ${childName} element placed as ${part}`, entries: [] });
    }
  }
  return items;
}
