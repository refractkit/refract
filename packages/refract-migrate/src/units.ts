// 0.1's `units` build option as slot `unit` settings (step 220b, ADR 0002 decision 6, Q373, Q1228). 0.1 resolved a length's unit by role, most specific first (`core/units.ts`, `resolveRoleUnit`): the
// property (`layout.spacing`), a built-in property seed (`typography.lineHeight` none, `typography.letterSpacing` em), the subsystem (`layout`), `default`, a built-in fallback (`typography.fontSize` rem),
// px. 0.2 has the unit on the slot beside its tokens (`layout: { spacing: { unit: "rem", ... } }`), for the slots that take one. This file reads what 0.1 would have printed for each slot the theme has,
// and returns a `unit` for the slots whose 0.1 unit is not what 0.2 prints by default; the roles that name no 0.2 slot, or a unit the slot does not take, are listed.
import { isObj } from "./path.js";

/** The slots that take `unit` in 0.2 (the length slots of ADR 0002 decision 6): the units each takes, and the unit 0.2 prints when none is written. */
const SLOTS: Readonly<Record<string, { takes: readonly string[]; fallback: string }>> = {
  "layout.spacing": { takes: ["px", "rem"], fallback: "px" },
  "layout.gutters": { takes: ["px", "rem"], fallback: "px" },
  "layout.sizes": { takes: ["px", "rem"], fallback: "px" },
  "borders.width": { takes: ["px", "rem"], fallback: "px" },
  "borders.radius": { takes: ["px", "rem"], fallback: "px" },
  "borders.offset": { takes: ["px", "rem"], fallback: "px" },
  "effects.blur": { takes: ["px", "rem"], fallback: "px" },
  "typography.fontSize": { takes: ["px", "rem"], fallback: "rem" },
  "typography.letterSpacing": { takes: ["em", "px"], fallback: "em" },
};
/** 0.1's built-in property-grain seed (it beats the subsystem and `default`), and its fallback below them. */
const SEED: Readonly<Record<string, string>> = { "typography.lineHeight": "none", "typography.letterSpacing": "em" };
const FALLBACK: Readonly<Record<string, string>> = { "typography.fontSize": "rem" };

/** 0.1's `resolveRoleUnit`. */
export function roleUnit(path: string, units: Readonly<Record<string, unknown>>): string {
  const sub = path.slice(0, path.indexOf("."));
  const own = (k: string): string | undefined => (typeof units[k] === "string" ? (units[k] as string) : undefined);
  return own(path) ?? SEED[path] ?? own(sub) ?? own("default") ?? FALLBACK[path] ?? "px";
}

export interface UnitRewrite {
  /** The slot paths to write `unit` on, with the unit. */
  slots: Record<string, string>;
  /** One line per role, for the report's done list. */
  done: string[];
  /** The roles (or the parts of one) 0.2 has no setting for, each with what 0.1 printed and the fix. */
  dropped: { path: string; what: string; fix: string }[];
}

/** The length paths of 0.1 that print a unit but are no slot in 0.2: a shadow's geometry (0.2 prints px) and a line height (unitless). */
const NO_SLOT: Readonly<Record<string, string>> = { "effects.shadow": "px", "typography.lineHeight": "none" };

/** What a 0.1 `units` option becomes for the 0.1 raw theme `raw` (the paths it has): one line or item per role. */
export function unitSlots(units: Readonly<Record<string, unknown>>, raw: unknown): UnitRewrite {
  const out: UnitRewrite = { slots: {}, done: [], dropped: [] };
  const has = (path: string): boolean => {
    const [d, s] = path.split(".") as [string, string];
    return isObj(raw) && isObj(raw[d]) && (raw[d] as Record<string, unknown>)[s] !== undefined;
  };
  const own = (k: string): boolean => typeof units[k] === "string";
  /** The role key whose unit 0.1 printed for the path (the most specific one), or `seed` / `fallback`. */
  const winner = (path: string): string => (own(path) ? path : SEED[path] !== undefined ? "seed" : own(path.slice(0, path.indexOf("."))) ? path.slice(0, path.indexOf(".")) : own("default") ? "default" : "fallback");
  const paths = [...Object.keys(SLOTS), ...Object.keys(NO_SLOT)].filter(has);
  const known = new Set(["default", ...Object.keys(SLOTS), ...Object.keys(NO_SLOT), ...[...Object.keys(SLOTS), ...Object.keys(NO_SLOT)].map((p) => p.slice(0, p.indexOf(".")))]);
  for (const [k, v] of Object.entries(units)) {
    if (typeof v !== "string") continue;
    const role = `units.${k}`;
    if (!known.has(k) || (k.indexOf(".") < 0 && k !== "default" && !["layout", "borders", "effects", "typography"].includes(k))) {
      out.dropped.push({ path: role, what: `the role ${k} (${v}) names no length path that takes a unit in 0.2`, fix: "write the lengths of that value as strings with their unit, or remove the role" });
      continue;
    }
    const reached = paths.filter((p) => winner(p) === k);
    if (reached.length === 0) {
      out.done.push(`${role}: ${v} reaches no token of this theme, so nothing is written`);
      continue;
    }
    const wrote: string[] = [];
    const same: string[] = [];
    for (const p of reached) {
      const slot = SLOTS[p];
      if (slot === undefined) {
        const was = NO_SLOT[p]!;
        if (v === was) same.push(p);
        else out.dropped.push({ path: role, what: `0.1 printed ${p} in ${v}, and 0.2 has no unit setting there (it prints ${was === "none" ? "no unit" : was})`, fix: p === "effects.shadow" ? 'write the shadow\'s lengths as strings with their unit ("0.5rem")' : "write the line heights as unitless numbers" });
      } else if (v === slot.fallback) same.push(p);
      else if (slot.takes.includes(v)) {
        out.slots[p] = v;
        wrote.push(p);
      } else out.dropped.push({ path: role, what: `0.1 printed ${p} in ${v}, and the slot takes ${slot.takes.join(" or ")} in 0.2`, fix: `write the lengths of ${p} as strings with their unit ("1${v}"), or choose ${slot.takes.join(" or ")} as its unit` });
    }
    const parts = [...(wrote.length > 0 ? [`written as unit ${JSON.stringify(v)} on ${wrote.join(", ")}`] : []), ...(same.length > 0 ? [`${same.join(", ")} already print it in 0.2`] : [])];
    if (parts.length > 0) out.done.push(`${role}: ${v}: ${parts.join("; ")}`);
  }
  return out;
}
