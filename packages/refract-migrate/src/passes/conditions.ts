// 0.1 condition keys → 0.2 conditions (step 217, ADR 0004 decisions 4, 5, 7; Q1185; P5's `stateAtom`, scratch/probes-0.2/p5-migration/convert.mjs). A 0.1 state is a CSS state, an aria state, a data
// attribute, a direction or a reader setting (0.1's "Recipes and states"); 0.2 names a core state in camelCase, an aria form that a core state holds by that state (one spelling, C21), any other aria or data
// attribute as `aria` / `data`, a direction and a reader setting as `env`. A 0.1 `within` is placed by the caller (the component's axis map, Q1226); a state no core state holds is an alias (Q1225).
import { isKnownBreakpoint, isZeroBreakpoint, nextBreakpoint } from "./breakpoint-order.js";
export { DEFAULT_BREAKPOINTS, isZeroBreakpoint, nextBreakpoint, useBreakpoints } from "./breakpoint-order.js";
import { ARIA_ATTRIBUTE_STATE, CORE_BANDS, STATE_ARIA } from "@theme-registry/refract/build";
import { isObj } from "../path.js";
import { canon } from "./emit.js";
import { modeOf } from "./values-shared.js";
import type { Dict } from "../types.js";

/** 0.2's core states, camelCase: the four bands of core's grammar (`CORE_BANDS`). */
export const CORE_STATES: ReadonlySet<string> = new Set((Object.values(CORE_BANDS) as readonly (readonly string[])[]).flat());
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
    const held = (STATE_ARIA as Readonly<Record<string, string>>)[`${name}=${value ?? "true"}`];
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

// 0.1's containers: the sizes of each, in ascending order (a container condition reaches the next size up with `max`, as a breakpoint does).
let CONTAINERS: Record<string, string[]> = {};
/** Sets the container sizes from a 0.1 theme's `containers` (the components pass calls it once per run). */
export function useContainers(containers: unknown): void {
  CONTAINERS = {};
  if (!isObj(containers)) return;
  for (const [name, c] of Object.entries(containers)) {
    const sizes = isObj(c) ? c["sizes"] : undefined;
    if (isObj(sizes)) CONTAINERS[name] = Object.entries(sizes).filter(([, v]) => typeof v === "number").sort(([, x], [, y]) => (x as number) - (y as number)).map(([k]) => k);
  }
}
/**
 * A 0.1 container entry (`container`, `size`, `query`) as 0.2's `if.container`, `{ <name>: <at> }`. 0.1's default query is min (the size and up), which is the bare size; `max` reaches up to the next size (`{ max: <next> }`, none for
 * the widest) and `exact` is the size's own range (`{ only }`). `undefined` for a container or size the theme does not declare, or a `max` with no upper end.
 */
export function containerCondition(container: unknown, size: unknown, query: unknown): Dict | undefined {
  if (typeof container !== "string" || typeof size !== "string") return undefined;
  const order = Object.prototype.hasOwnProperty.call(CONTAINERS, container) ? CONTAINERS[container] : undefined;
  if (order === undefined || !order.includes(size)) return undefined;
  if (query === undefined || query === "min") return { [container]: size };
  if (query === "exact") return { [container]: { only: size } };
  if (query !== "max") return undefined;
  const next = order[order.indexOf(size) + 1];
  return next === undefined ? undefined : { [container]: { max: next } };
}

/** A 0.1 breakpoint entry's `at`: `query` min (from the breakpoint up), max (0.1: up to the next breakpoint, so 0.2's `{ max: <next> }`, none for the last one), or exact, 0.1's default for a recipe (the breakpoint's own range). `undefined`: no condition. */
export function atCondition(breakpoint: string, query: unknown): unknown {
  // the zero-width breakpoint is not written (Q1266): from it up is every width (the base), its own window and a max reach up to the next breakpoint
  if (isZeroBreakpoint(breakpoint)) {
    if (query === "min") return undefined;
    const next = nextBreakpoint(breakpoint);
    return next === undefined ? undefined : { max: next };
  }
  if (query === "min") return breakpoint;
  if (query === "max") {
    if (!isKnownBreakpoint(breakpoint)) return { max: breakpoint };
    const next = nextBreakpoint(breakpoint);
    return next === undefined ? undefined : { max: next };
  }
  return { only: breakpoint };
}

// ---- aliases (Q1225, reworked by Q1253, Q1255, Q1257): a 0.1 aria or data state no core state holds is a theme-level `states` alias, placed where 0.1 sorted it

// 0.1's state order (`core/states.ts`, `STATE_SELECTORS`): a slot per CSS state or aria attribute (its values follow it), `data-*` last. The second member is the 0.2 core state the slot is (a
// CSS name, or the state the aria form is), for the place the alias takes. The bands and positions of those states are core's (`CORE_BANDS`), not copied here.
const SLOTS_01: readonly (readonly [string, string | null])[] = [
  ["rtl", null], ["ltr", null], ["link", "link"], ["visited", "visited"], ["hover", "hover"], ["focus", "focus"], ["focus-visible", "focusVisible"], ["focus-within", "focusWithin"], ["active", "active"],
  ["checked", "checked"], ["indeterminate", "indeterminate"], ["open", "open"], ["aria-selected", "selected"], ["aria-expanded", "expanded"], ["aria-sort", null], ["placeholder-shown", "placeholderShown"],
  ["aria-invalid", "invalid"], ["aria-checked", "checked"], ["aria-current", "current"], ["aria-busy", null], ["aria-hidden", null], ["read-only", "readOnly"], ["aria-readonly", "readOnly"], ["aria-required", "required"],
  ["aria-disabled", "disabled"], ["disabled", "disabled"], ["pressed", "pressed"], ["aria-pressed", "pressed"], ["placeholder", null], ["data-", null],
];
/** A core state's place in 0.2: its band, then its position in the band (the order of `CORE_BANDS`). Higher beats lower. */
export function coreRank(state: string): number {
  const bands = Object.values(CORE_BANDS) as readonly (readonly string[])[];
  for (let b = 0; b < bands.length; b++) {
    const i = bands[b]!.indexOf(state);
    if (i >= 0) return b * 100 + i;
  }
  return -1;
}
const slotOf = (s: string): string => (s.startsWith("data-") ? "data-" : s.startsWith("aria-") ? s.split("=")[0]! : s);
/** Where 0.1 sorted a state: its slot, a value form after the bare one. */
export const order01 = (s: string): number => SLOTS_01.findIndex(([n]) => n === slotOf(s)) * 10 + (s.startsWith("aria-") && s.includes("=") ? 1 : 0);
/** The `as` of the alias for a 0.1 aria or data state: among the core states 0.1 ranked before it (its slot, for a value form: the bare one came first), the one with the highest 0.2 band and position, so the alias beats every state it beat in 0.1 (`hover` when none). */
export function aliasPlace(s: string): string {
  const at = SLOTS_01.findIndex(([n]) => n === slotOf(s));
  if (at < 0) return "hover";
  let best = "hover";
  for (let i = 0; i < (s.includes("=") ? at + 1 : at); i++) {
    const c = SLOTS_01[i]![1];
    if (c !== null && coreRank(c) > coreRank(best)) best = c;
  }
  return best;
}

const cap = (s: string): string => (s === "" ? s : s[0]!.toUpperCase() + s.slice(1));
// the words the printed class takes as a prefix (a kebab alias name that starts with one is an error, ADR 0004 decision 5), and the names breakpoints, containers and environments share with aliases (ADR 0007 decision 4)
const PREFIXED = /^(group|max|only|data|aria|not)[A-Z]/;
const RESERVED = ["max", "only", "group", "not", "data", "aria", "print", "reducedMotion", "motionSafe", "forcedColors", "moreContrast", "rtl", "ltr"];
/** A name as core compares it with the core states: case and `-`/`_` ignored (`readonly` is `readOnly`). */
const flat = (v: string): string => v.toLowerCase().replace(/[-_]/g, "");

/** One alias written, for the report and for the order checks. */
export interface AliasMeta {
  /** The 0.1 state (`data-loading`). */
  source: string;
  /** The name read in the parts. */
  name: string;
  /** What the alias sorts directly after as written: the core state, or the alias before it in 0.1's order when several share one place (Q1261). */
  as: string;
  /** The core state the chain starts at, and the alias's index in it (0 = the first). */
  root: string;
  chain: number;
  /** The first 0.1 place that read it. */
  from?: (string | number)[];
  /** `aria:sort` / `data:state`, and the value: two aliases of one attribute with different values never match together. */
  attr: string;
  value?: string;
  /** Where 0.1 sorted it, and the order of first appearance among those sorted alike (0.1's stable sort). */
  order: number;
  seq: number;
}

const attrOf = (c: Dict): { kind: "aria" | "data"; name: string; value?: string } | undefined => {
  const kind = c["aria"] !== undefined ? "aria" : c["data"] !== undefined ? "data" : undefined;
  if (kind === undefined) return undefined;
  const v = c[kind];
  if (typeof v === "string") return { kind, name: v };
  if (isObj(v)) {
    const [name, value] = Object.entries(v)[0] ?? [];
    return name === undefined ? undefined : { kind, name, value: String(value) };
  }
  return undefined;
};
/** Whether core already places this aria condition at its state (`aria-current` and `aria-invalid`, any value but "false": `ARIA_ATTRIBUTE_STATE`): no alias. */
export const placedByCore = (cond: Dict): boolean => {
  const a = attrOf(cond);
  return a !== undefined && a.kind === "aria" && a.name in ARIA_ATTRIBUTE_STATE && a.value !== "false";
};

interface Reg {
  key: string;
  state: string;
  cond: Dict;
  a: NonNullable<ReturnType<typeof attrOf>>;
  order: number;
  seq: number;
  used: boolean;
  from?: (string | number)[];
  name?: string;
}

/**
 * The theme-level `states` aliases a migration writes, one per distinct condition (an aria or data state no core state holds). The states are `register`ed first, from a pass over the whole 0.1 theme, so the names
 * (`finalize`) are settled in 0.1's order and never depend on which recipe is read first; `place` then gives the condition to write. The table is in 0.1's order (`STATE_SELECTORS`, data states last, in order of
 * first appearance), and aliases sharing one place are written as a chain, each `as` the one before (Q1261), so the order is explicit.
 */
export class AliasBook {
  private readonly regs = new Map<string, Reg>();
  private readonly byName = new Map<string, Reg>();
  private final = false;
  private readonly reserved: string[];
  /** The 0.1 place being read, set by the reader of the entries. */
  at: (string | number)[] | undefined;
  constructor(reserved: Iterable<string> = []) {
    this.reserved = [...CORE_STATES, ...RESERVED, ...reserved];
  }
  /** Notes a 0.1 aria or data state (`cond` is what `stateCondition` gave), in the order it is met. */
  register(state: string, cond: Dict): void {
    const a = attrOf(cond);
    if (a === undefined || placedByCore(cond)) return;
    const key = canon(cond);
    if (!this.regs.has(key)) this.regs.set(key, { key, state, cond, a, order: order01(state), seq: this.regs.size, used: false });
  }
  /** Names every registered state, in 0.1's order: the first to take a name keeps it (the aria form, which 0.1 sorted before the data ones), a later one adds its source as a suffix. */
  finalize(): void {
    const taken = new Set(this.reserved.map(flat));
    const word = (v: string): string => camel(v).replace(/[^A-Za-z0-9]/g, "");
    const core = (n: string): string | undefined => (Object.values(CORE_BANDS) as readonly (readonly string[])[]).flat().find((c) => flat(c) === flat(n));
    for (const r of this.regs.values()) if (r.name !== undefined) taken.add(flat(r.name));
    for (const r of this.sorted()) {
      if (r.name !== undefined) continue;
      const attr = core(r.a.name) ?? word(r.a.name);
      const base = attr + (r.a.value === undefined ? "" : cap(word(r.a.value)));
      const source = r.a.kind === "aria" ? "Aria" : "Data";
      let name = base;
      if (PREFIXED.test(base)) name = `is${cap(base)}`;
      // an attribute named like a core state (`aria-readonly`) is never a plain twin of it
      else if (taken.has(flat(base)) || core(r.a.name) !== undefined) name = `${base}${source}`;
      for (let i = 2; taken.has(flat(name)); i++) name = `${base}${source}${i}`;
      taken.add(flat(name));
      r.name = name;
      this.byName.set(name, r);
    }
    this.final = true;
  }
  private sorted(): Reg[] {
    return [...this.regs.values()].sort((x, y) => x.order - y.order || x.seq - y.seq);
  }
  /** The condition to write for a 0.1 aria or data state: the raw `aria` condition where core places it at its state, else `{ state: <alias> }`. */
  place(state: string, cond: Dict): Dict {
    if (attrOf(cond) === undefined || placedByCore(cond)) return cond;
    if (!this.regs.has(canon(cond))) {
      this.register(state, cond);
      this.final = false;
    }
    if (!this.final) this.finalize();
    const r = this.regs.get(canon(cond))!;
    r.used = true;
    if (r.from === undefined && this.at !== undefined) r.from = [...this.at];
    return { state: r.name! };
  }
  private metaOf(r: Reg, as: string, chain: number): AliasMeta {
    return { source: r.state, name: r.name!, as, root: aliasPlace(r.state), chain, attr: `${r.a.kind}:${r.a.name}`, ...(r.a.value !== undefined && { value: r.a.value }), ...(r.from !== undefined && { from: r.from }), order: r.order, seq: r.seq };
  }
  /** The aliases read, in the order they are written. */
  list(): readonly AliasMeta[] {
    const last = new Map<string, { name: string; n: number }>();
    return this.sorted().filter((r) => r.used).map((r) => {
      const root = aliasPlace(r.state);
      const prev = last.get(root);
      last.set(root, { name: r.name!, n: (prev?.n ?? -1) + 1 });
      return this.metaOf(r, prev?.name ?? root, (prev?.n ?? -1) + 1);
    });
  }
  get size(): number {
    return this.list().length;
  }
  /** The meta of a written alias. */
  meta(name: string): AliasMeta | undefined {
    return this.list().find((m) => m.name === name);
  }
  /** The `states` value to write: `{ as, members }` per alias, in 0.1's order. */
  out(): Dict {
    return Object.fromEntries(this.list().map((m) => [m.name, { as: m.as, members: [this.byName.get(m.name)!.cond] }]));
  }
}

/** What a caller gives `entryCondition`: the alias book (without it an aria or data condition is kept as it is), the reader of a `within` string (the component's axis map), and whether a responsive `variant` swap is read. */
export interface CondOpts {
  aliases?: AliasBook;
  within?: (w: string) => { ok: true; subject: Dict } | { ok: false; why: string };
  swap?: boolean;
}

/** Why a 0.1 entry's condition has no 0.2 form here, or the condition (without `axis`; the caller adds a `target`'s). `swap` is the sibling a responsive `variant` adopts. */
export type ConditionResult = { ok: true; cond: Dict; target?: string; pseudo?: string; swap?: string; order?: number; order2?: number } | { ok: false; why: string; fix?: string };

/** The 0.1 condition keys of a state or responsive entry → one 0.2 condition. */
export function entryCondition(e: Dict, opts: CondOpts = {}): ConditionResult {
  const cond: Dict = {};
  // the condition of another element: the entry's `state` and `has` belong to it (0.1: the element the `within` names)
  let subject: Dict | undefined;
  if (e["within"] !== undefined) {
    const r = typeof e["within"] === "string" ? opts.within?.(e["within"]) : undefined;
    if (r === undefined) return { ok: false, why: "a within read the component's map cannot place", fix: "the 0.1 within names nothing 0.2 can read: remove it" };
    if (!r.ok) return { ok: false, why: r.why, fix: /own part/.test(r.why) ? "read the part's own state instead (a state of this part, not a within)" : "the 0.1 within names nothing: remove it, or name a recipe the component has" };
    subject = { ...r.subject };
  }
  let swap: string | undefined;
  if (e["variant"] !== undefined) {
    if (!opts.swap || typeof e["variant"] !== "string" || typeof e["breakpoint"] !== "string") return { ok: false, why: "a responsive swap to a sibling recipe (variant:)" };
    swap = e["variant"];
  }
  if (e["orientation"] !== undefined) return { ok: false, why: "an orientation condition" };
  let container: Dict | undefined;
  if (e["container"] !== undefined) {
    container = containerCondition(e["container"], e["size"], e["query"]);
    if (container === undefined) return { ok: false, why: typeof e["container"] !== "string" || typeof e["size"] !== "string" ? "a container condition with no container or size" : `the container condition ${JSON.stringify(e["container"])} ${JSON.stringify(e["size"])}${e["query"] === undefined ? "" : ` (${JSON.stringify(e["query"])})`}: the theme's containers declare no such size, or it has no upper end`, fix: "declare the container and its sizes in `containers`, or write the entry by hand" };
  }
  // an aria or data condition no core state holds is its alias, in the place 0.1 sorted it
  const placed = (s: string, c: Dict): Dict => (opts.aliases !== undefined ? opts.aliases.place(s, c) : c);
  let pseudo: string | undefined;
  if (typeof e["state"] === "string") {
    if (e["state"] === "placeholder") pseudo = "placeholder";
    else {
      const c = stateCondition(e["state"]);
      if (c === undefined) return { ok: false, why: `the state ${JSON.stringify(e["state"])} has no 0.2 condition` };
      if (c["env"] !== undefined) Object.assign(cond, c);
      else Object.assign(subject ?? cond, placed(e["state"], c));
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
    if (s === undefined || c === undefined || (c["state"] === undefined && c["aria"] === undefined && c["data"] === undefined)) return { ok: false, why: `has ${JSON.stringify(e["has"])} has no 0.2 form` };
    const h = placed(s, c);
    if (h["data"] !== undefined) return { ok: false, why: `has ${JSON.stringify(e["has"])}: a data condition in a has needs an alias` };
    (subject ?? cond)["has"] = h;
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
  if (container !== undefined) cond["container"] = container;
  if (subject !== undefined) cond["within"] = subject;
  const target = typeof e["target"] === "string" ? e["target"] : undefined;
  // where 0.1 sorted the entry (its state, else its `has`'s state): the order checks compare it
  const own = typeof e["state"] === "string" ? e["state"] : typeof e["has"] === "string" ? e["has"] : undefined;
  const order = own !== undefined ? order01(own) : undefined;
  // and its `has` when it has a state too: 0.1's sort key reads it after the state (the winner comparison, 223a)
  const order2 = typeof e["state"] === "string" && typeof e["has"] === "string" ? order01(e["has"]) : undefined;
  return { ok: true, cond, ...(target !== undefined && { target }), ...(pseudo !== undefined && { pseudo }), ...(swap !== undefined && { swap }), ...(order !== undefined && order >= 0 && { order }), ...(order2 !== undefined && order2 >= 0 && { order2 }) };
}

/** The keys of a 0.1 state or responsive entry that are its condition. */
export const CONDITION_KEYS = new Set(["state", "has", "within", "mode", "target", "env", "breakpoint", "query", "variant", "orientation", "container", "size", "pseudo"]);

/** Where 0.1 sorted a core state (the last of its slots: `disabled` is also `aria-disabled`), for `states.ts`: higher sorted later, so won. */
export const coreOrder01 = (state: string): number => SLOTS_01.reduce((last, [, c], i) => (c === state ? i : last), -1) * 10;

/** Notes every aria and data state a 0.1 recipe group reads (an entry's `state` and `has`, in a recipe, a variant, a responsive entry or a `pseudo` block), in document order, so the alias names are settled before any recipe is read. */
export function scanStates(node: unknown, book: AliasBook): void {
  const note = (s: unknown): void => {
    const name = typeof s === "string" ? s : isObj(s) && typeof s["state"] === "string" ? s["state"] : undefined;
    const c = name === undefined ? undefined : stateCondition(name);
    if (name !== undefined && c !== undefined) book.register(name, c);
  };
  const entry = (e: unknown): void => {
    if (isObj(e)) {
      note(e["state"]);
      note(e["has"]);
    }
  };
  if (Array.isArray(node)) node.forEach((x) => scanStates(x, book));
  else if (isObj(node)) {
    const s = node["states"];
    if (Array.isArray(s)) s.forEach(entry);
    else if (isObj(s)) for (const k of Object.keys(s)) note(k);
    if (Array.isArray(node["responsive"])) node["responsive"].forEach(entry);
    for (const [k, v] of Object.entries(node)) if (k !== "css" && k !== "vars") scanStates(v, book);
  }
}
