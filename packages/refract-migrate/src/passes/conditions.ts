// 0.1 condition keys → 0.2 conditions (step 217, ADR 0004 decisions 4, 5, 7; Q1185; P5's `stateAtom`, scratch/probes-0.2/p5-migration/convert.mjs). A 0.1 state is a CSS state, an aria state, a data
// attribute, a direction or a reader setting (0.1's "Recipes and states"); 0.2 names a core state in camelCase, an aria form that a core state holds by that state (one spelling, C21), any other aria or data
// attribute as `aria` / `data`, a direction and a reader setting as `env`. A 0.1 `within` reads a sibling recipe: that is S13's (Q1185), so an entry with one is left for it.
import { isObj } from "../path.js";
import { modeOf } from "./values-shared.js";
import type { Dict } from "../types.js";

/** 0.2's core states (core's `CORE_BANDS`, conventions section 3), camelCase. */
export const CORE_STATES: ReadonlySet<string> = new Set([
  "first", "last", "only", "odd", "even", "empty", "link", "visited", "target", "placeholderShown", "required", "optional", "autofill",
  "hover", "focus", "focusVisible", "focusWithin", "active",
  "current", "checked", "indeterminate", "selected", "expanded", "open", "pressed",
  "invalid", "userInvalid", "readOnly", "disabled",
]);
/** The aria forms a core state holds (core's `STATE_ARIA`): `<attribute>=<value>` → the state. */
const STATE_ARIA: Readonly<Record<string, string>> = {
  "checked=true": "checked",
  "checked=mixed": "indeterminate",
  "selected=true": "selected",
  "expanded=true": "expanded",
  "pressed=true": "pressed",
  "readonly=true": "readOnly",
  "disabled=true": "disabled",
  "required=true": "required",
};
const camel = (s: string): string => s.replace(/-+([a-z0-9])/g, (_, c: string) => c.toUpperCase());

/** One 0.1 state string → the 0.2 condition keys it is (`{ state }`, `{ aria }`, `{ data }`, `{ env }`), or undefined when 0.2 has no condition for it. */
export function stateCondition(s: string): Dict | undefined {
  if (s === "motion-reduce") return { env: "reduced-motion" };
  if (s === "motion-safe") return { env: "motion-safe" };
  if (s === "rtl" || s === "ltr") return { env: { dir: s } };
  // 0.1's deprecated alias of aria-pressed
  if (s === "pressed") return { state: "pressed" };
  if (s.startsWith("aria-")) {
    const [name, value] = s.slice(5).split("=") as [string, string | undefined];
    if (!/^[a-z]+$/.test(name)) return undefined;
    const held = STATE_ARIA[`${name}=${value ?? "true"}`];
    if (held !== undefined) return { state: held };
    return value === undefined || value === "true" ? { aria: name } : { aria: { [name]: value } };
  }
  if (s.startsWith("data-")) {
    const [name, value] = s.slice(5).split("=") as [string, string | undefined];
    return value === undefined ? { data: name } : { data: { [name]: value } };
  }
  const c = camel(s);
  return CORE_STATES.has(c) ? { state: c } : undefined;
}

/** A 0.1 `mode` condition (`"size.sm"`, or a list: all of them) → 0.2's `mode: { size: "sm" }`. */
export function modeCondition(m: unknown): Dict | undefined {
  const list = Array.isArray(m) ? m : [m];
  const out: Dict = {};
  for (const x of list) {
    const p = modeOf(x);
    if (p === undefined || out[p[0]] !== undefined) return undefined;
    out[p[0]] = p[1];
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

// 0.1's breakpoints in ascending order (its defaults when the theme has none): `query: "max"` reaches up to the next one (0.1 printed `max-width: <next> - 0.02px`).
const DEFAULT_BREAKPOINTS: Record<string, number> = { xs: 0, sm: 576, md: 768, lg: 992, xl: 1280 };
let ORDER: string[] = Object.keys(DEFAULT_BREAKPOINTS);
/** Sets the breakpoint order from a 0.1 theme's `breakpoints` (the components pass calls it once per run). */
export function useBreakpoints(bps: unknown): void {
  const b = (typeof bps === "object" && bps !== null && !Array.isArray(bps) ? bps : DEFAULT_BREAKPOINTS) as Record<string, unknown>;
  ORDER = Object.entries(b).filter(([, v]) => typeof v === "number").sort(([, x], [, y]) => (x as number) - (y as number)).map(([k]) => k);
}

/** A 0.1 breakpoint entry's `at`: `query` min (from the breakpoint up), max (0.1: up to the next breakpoint, so 0.2's `{ max: <next> }`, none for the last one), or exact, 0.1's default for a recipe (the breakpoint's own range). `undefined`: no condition. */
export function atCondition(breakpoint: string, query: unknown): unknown {
  if (query === "min") return breakpoint;
  if (query === "max") {
    const i = ORDER.indexOf(breakpoint);
    if (i < 0) return { max: breakpoint };
    return i + 1 < ORDER.length ? { max: ORDER[i + 1] } : undefined;
  }
  return { only: breakpoint };
}

/** Why a 0.1 entry's condition has no 0.2 form here, or the condition (without `axis`; the caller adds a `target`'s). */
export type ConditionResult = { ok: true; cond: Dict; target?: string; pseudo?: string } | { ok: false; why: string };

/** The 0.1 condition keys of a state or responsive entry → one 0.2 condition. `fields` names the keys of the entry that are not conditions (its declarations). */
export function entryCondition(e: Dict): ConditionResult {
  const cond: Dict = {};
  if (e["within"] !== undefined) return { ok: false, why: "a within read (a sibling's state): converted with the relations (S13)" };
  if (e["variant"] !== undefined) return { ok: false, why: "a responsive swap to a sibling recipe (variant:)" };
  if (e["orientation"] !== undefined) return { ok: false, why: "an orientation condition" };
  if (e["container"] !== undefined) return { ok: false, why: "a container condition" };
  let pseudo: string | undefined;
  if (typeof e["state"] === "string") {
    if (e["state"] === "placeholder") pseudo = "placeholder";
    else {
      const c = stateCondition(e["state"]);
      if (c === undefined) return { ok: false, why: `the state ${JSON.stringify(e["state"])} has no 0.2 condition` };
      Object.assign(cond, c);
    }
  } else if (e["state"] !== undefined) return { ok: false, why: "a state that is not a name" };
  if (e["env"] !== undefined) {
    const c = typeof e["env"] === "string" ? stateCondition(e["env"]) : undefined;
    if (c === undefined || cond["env"] !== undefined) return { ok: false, why: `the env ${JSON.stringify(e["env"])}` };
    Object.assign(cond, c);
  }
  if (e["has"] !== undefined) {
    const s = typeof e["has"] === "string" ? e["has"] : isObj(e["has"]) && typeof e["has"]["state"] === "string" ? e["has"]["state"] : undefined;
    const c = s === undefined ? undefined : stateCondition(s);
    if (c === undefined || (c["state"] === undefined && c["aria"] === undefined)) return { ok: false, why: `has ${JSON.stringify(e["has"])} has no 0.2 form` };
    cond["has"] = c;
  }
  if (e["mode"] !== undefined) {
    const m = modeCondition(e["mode"]);
    if (m === undefined) return { ok: false, why: `the mode ${JSON.stringify(e["mode"])}` };
    cond["mode"] = m;
  }
  if (typeof e["breakpoint"] === "string") {
    if (e["query"] !== undefined && !["min", "max", "exact"].includes(e["query"] as string)) return { ok: false, why: `the query ${JSON.stringify(e["query"])}` };
    const a = atCondition(e["breakpoint"], e["query"]);
    if (a !== undefined) cond["at"] = a;
  }
  const target = typeof e["target"] === "string" ? e["target"] : undefined;
  return { ok: true, cond, ...(target !== undefined && { target }), ...(pseudo !== undefined && { pseudo }) };
}

/** The keys of a 0.1 state or responsive entry that are its condition. */
export const CONDITION_KEYS = new Set(["state", "has", "within", "mode", "target", "env", "breakpoint", "query", "variant", "orientation", "container", "size", "pseudo"]);
