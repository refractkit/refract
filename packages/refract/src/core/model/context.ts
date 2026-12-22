// The model's context from the raw theme (ADR 0001 decision 1): breakpoints, containers, the modes registry and the states
// vocabulary, as WRITTEN. The implied registry (modes a token's table implies, breakpoints used by `at`, the standard set) is
// M1.T2.S10's: it passes `implied` and the written entry only overrides (the merge rule is on `buildContext`). Input is a raw theme
// that passed the grammar, so the shape rules are not repeated; the rules the shape can't hold are here (plan M1.T2.S2). Axes and
// kinds are filled by later steps.
import { kebab } from "../names/index.js";
import { clashText, formatPath } from "../schema/index.js";
import { BIND_FEATURE_TEXT, CORE_BANDS, CORE_STATES, ENV, parseBind, STATE_ARIA } from "../grammar/conditions.js";
import { PSEUDOS } from "../grammar/component.js";
import { parseLength, px, sameWidthText } from "../grammar/context.js";
import { isPlain } from "../schema/builder.js";
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import type { RawThemeInput } from "../types/index.js";
import { BANDS } from "./types.js";
import { BRAND_MODE } from "./brand-name.js";
import type { Band, BindInfo, Breakpoint, Container, Context, ModeInfo, StateInfo, StateMember } from "./types.js";

type Raw = RawThemeInput;
/** What S10 implies: breakpoints and containers in the raw forms, and modes as their values only (ADR 0003 decision 1: `["default", "compact"]`). */
export interface ImpliedRegistry {
  breakpoints?: Raw["breakpoints"];
  containers?: Raw["containers"];
  modes?: Readonly<Record<string, readonly (string | true)[]>>;
  /** Every use that implied an entry (raw-theme paths), whole: the note lists a few, the manifest keeps them all. `buildContext` ignores it. */
  uses?: { modes: Readonly<Record<string, readonly string[]>>; breakpoints?: readonly string[] };
}
export interface BuiltContext {
  context: Context;
  messages: Message[];
}

/** `breakpoints: true`: Tailwind's set (ADR 0002 decision 13). */
export const STANDARD_BREAKPOINTS: Readonly<Record<string, number>> = { sm: 640, md: 768, lg: 1024, xl: 1280, "2xl": 1536 };

/** The band of each core state, from the grammar's one table (`CORE_BANDS`). */
export const CORE_STATE_BANDS: Readonly<Record<string, Band>> = Object.fromEntries(
  (Object.entries(CORE_BANDS) as [Band, readonly string[]][]).flatMap(([band, states]) => states.map((s) => [s, band] as const)),
);
/**
 * The states that share one position in ADR 0004 d7's table (comma-separated there; `→` separates positions): they sort neither before nor
 * after each other, so two of them setting one property differently are an overlap error, unless they never match together (step 144).
 */
const SHARED_POSITION: readonly (readonly string[])[] = [["first", "last", "only", "odd", "even", "empty"], ["required", "optional"], ["invalid", "userInvalid"]];
/** A core state's place in its band: the order of `CORE_BANDS`, a shared group counting once. */
const CORE_POSITION: Readonly<Record<string, number>> = Object.fromEntries(
  Object.values(CORE_BANDS).flatMap((states) => {
    let position = -1;
    return states.map((s, i) => {
      const group = SHARED_POSITION.find((g) => g.includes(s));
      if (!(group && i > 0 && group.includes(states[i - 1]!))) position++;
      return [s, position] as const;
    });
  }),
);
/** The number of positions in a band. */
const positionsIn = (band: keyof typeof CORE_BANDS): number => Math.max(...CORE_BANDS[band].map((s) => CORE_POSITION[s]!)) + 1;

/** A message with the level its code registers (C5-C7); a fix is written for errors and warnings. */
function msg(code: Code, path: string, problem: string, fix?: string, sources?: { path: string }[]): Message {
  return { code, level: CODES[code].level, path, problem, ...(fix !== undefined && { fix }), ...(sources && { sources }) };
}
const RESERVED_VALUES = ["default", "bind", "scheme"];

const list = (xs: readonly string[]): string => xs.map((x) => JSON.stringify(x)).join(", ");

// ---- breakpoints and containers

/**
 * A written `breakpoints` replaces the implied set whole (ADR 0002 decision 13: declaring changes or replaces the set; a name outside
 * it is an error), so an example that writes three names has three.
 */
function buildBreakpoints(raw: Raw["breakpoints"], messages: Message[]): Breakpoint[] {
  if (raw === undefined) return [];
  const widths: Record<string, number | string> = raw === true ? { ...STANDARD_BREAKPOINTS } : raw;
  const out: Breakpoint[] = Object.entries(widths).map(([name, w]) => {
    const l = parseLength(w);
    return { name, min: { kind: "length" as const, ...l }, px: px(w) };
  });
  const seen = new Map<number, string>();
  for (const b of out) {
    const first = seen.get(b.px);
    if (first === undefined) seen.set(b.px, b.name);
    else {
      const t = sameWidthText("breakpoints", first, b.name, b.px);
      messages.push(msg("name.clash", `breakpoints.${b.name}`, t.problem, t.fix, [{ path: `breakpoints.${first}` }]));
    }
    if (b.px === 0) messages.push(msg("build.breakpoint-zero", `breakpoints.${b.name}`, `breakpoint ${JSON.stringify(b.name)} is 0: its entries hold at every width`, "give it a width, or write the entries in the base"));
  }
  return out.sort((a, b) => a.px - b.px);
}

/** The parts that establish a container: a name from `containers`, or `true` for the component's own name on the shared `$sizes` (ADR 0004 decision 2, Q431). A component with no `parts` is its own `root`. */
export function establishers(raw: Raw): { name: string; component: string; part: string; source: string; own: boolean }[] {
  const out: { name: string; component: string; part: string; source: string; own: boolean }[] = [];
  for (const [component, c] of Object.entries((raw as { components?: Record<string, unknown> }).components ?? {})) {
    if (component === "mixins" || !isPlain(c)) continue;
    const parts: [string, unknown, string][] = isPlain(c["parts"]) ? Object.entries(c["parts"]).map(([k, v]) => [k, v, `components.${component}.parts.${k}.container`]) : [["root", c, `components.${component}.container`]];
    for (const [part, p, path] of parts) {
      const v = isPlain(p) ? p["container"] : undefined;
      if (v === true) out.push({ name: component, component, part, source: path, own: true });
      else if (typeof v === "string") out.push({ name: v, component, part, source: path, own: false });
    }
  }
  return out;
}
/** The components whose parts say `container: true`: each establishes a container named after the component, on the shared `$sizes` (ADR 0004 decision 2, Q431). */
export function componentContainers(raw: Raw): string[] {
  return [...new Set(establishers(raw).filter((e) => e.own).map((e) => e.component))];
}

const byName = (raw: Raw): Map<string, { component: string; part: string; source: string }[]> => {
  const m = new Map<string, { component: string; part: string; source: string }[]>();
  for (const e of establishers(raw)) m.set(e.name, [...(m.get(e.name) ?? []), e]);
  return m;
};
function buildContainers(raw: Raw["containers"], rootSize: number, messages: Message[], by0: ReadonlyMap<string, { component: string; part: string; source: string }[]> = new Map()): Container[] {
  if (raw === undefined) return [];
  const shared = raw.$sizes;
  const sized = (owner: string, m: Record<string, number | string> | undefined) => {
    const out: Record<string, Container["sizes"][string]> = {};
    const seen = new Map<number, string>();
    const toPx = (w: number | string) => {
      const l = parseLength(w);
      return l.unit === "px" ? l.value : l.value * (l.unit === "rem" ? rootSize : 16);
    };
    for (const [k, w] of Object.entries(m ?? {}).sort(([, a], [, b]) => toPx(a) - toPx(b))) {
      const at = toPx(w);
      const first = seen.get(at);
      if (first !== undefined) {
        const t = sameWidthText("sizes", first, k, at);
        messages.push(msg("name.clash", `${owner}.${k}`, t.problem, t.fix, [{ path: `${owner}.${first}` }]));
      } else seen.set(at, k);
      out[k] = { kind: "length", value: at, unit: "px" };
    }
    return out;
  };
  const out: Container[] = [];
  for (const [name, entry] of Object.entries(raw)) {
    if (name === "$sizes" || entry === undefined) continue;
    const e = entry as { type?: "inline-size" | "size"; sizes?: Record<string, number | string> };
    const by = (by0.get(name) ?? []).map(({ component, part, source }) => ({ component, part, source }));
    out.push({ name, type: e.type ?? "inline-size", sizes: sized(e.sizes ? `containers.${name}.sizes` : "containers.$sizes", e.sizes ?? shared), ...(by.length > 0 && { establishedBy: by }) });
  }
  return out;
}

// ---- modes

type ModeEntry = NonNullable<NonNullable<Raw["modes"]>[string]>;
interface LongEntry {
  values?: readonly (string | true)[];
  default?: string;
  bind?: Record<string, string> | false;
  scheme?: Record<string, "light" | "dark">;
  pad?: boolean;
  flip?: false;
}
const long = (e: ModeEntry): LongEntry => (Array.isArray(e) ? { values: e } : (e as LongEntry));

/**
 * The merge rule (one for every key): the implied registry gives a mode's `values` only; the written entry overrides key by key
 * (its `values` replace the implied ones; a long form without `values` adjusts them). Everything else is derived from the final
 * values: the theme mode's `scheme` (light and dark by name) and its kept OS binding. The rules on how an entry is written (reserved
 * and duplicate value names, `bind`, `scheme`, `default`) run on the written entry only, so an implied entry is never blamed for
 * what nobody wrote.
 */
function buildModes(written: Raw["modes"], implied: ImpliedRegistry["modes"], messages: Message[]): Record<string, ModeInfo> {
  const w = Object.fromEntries(Object.entries(written ?? {}).filter(([k, v]) => k !== "nesting" && v !== undefined).map(([k, v]) => [k, long(v as ModeEntry)])) as Record<string, LongEntry>;
  const i = (implied ?? {}) as Record<string, readonly (string | true)[]>;
  const names = [...Object.keys(w), ...Object.keys(i).filter((k) => !(k in w))];

  // pass 1: the values of each mode, and whether it is on/off
  const valuesOf: Record<string, readonly (string | true)[]> = {};
  for (const n of names) {
    const v = w[n]?.values ?? i[n];
    if (v === undefined) messages.push(msg("build.mode-values-missing", `modes.${n}`, `${n} is a long-form entry with no values, and no token table implies it`, `list its values (${n}: { values: ["a", "b"], … }), or [true] for an on/off mode`));
    else valuesOf[n] = v;
  }
  const modeNames = names.filter((n) => valuesOf[n] !== undefined);
  const isOnOff = (n: string) => valuesOf[n]!.some((v) => v === true);
  // `brand` is the mode the build generates from the theme's brands (ADR 0003 decision 7): a theme may not declare or imply one
  if (modeNames.includes(BRAND_MODE)) messages.push(msg("name.reserved", `modes.${BRAND_MODE}`, `"${BRAND_MODE}" is the generated brand mode's name: the build makes it from the theme's brands`, `rename this mode (tenant, partner), or write the values as brands: { <name>: { … } }`));

  // the mode that writes `scheme` is the theme mode, one only; else the mode named `theme`
  const explicit = modeNames.filter((n) => w[n]?.scheme !== undefined && !isOnOff(n));
  for (const n of explicit.slice(1)) messages.push(msg("build.mode-scheme-twice", `modes.${n}.scheme`, `modes ${JSON.stringify(explicit[0])} and ${JSON.stringify(n)} both declare scheme`, "one mode is the theme mode: keep scheme on one and remove it from the other", [{ path: `modes.${explicit[0]}.scheme` }]));
  const themeMode = explicit[0] ?? (modeNames.includes("theme") && !isOnOff("theme") ? "theme" : undefined);
  if (w.theme !== undefined && explicit.length > 0 && explicit[0] !== "theme")
    messages.push(msg("name.reserved", "modes.theme", `"theme" is the theme mode's name, and ${JSON.stringify(explicit[0])} is the theme mode (it declares scheme)`, `rename this mode, or move scheme to it and remove it from ${JSON.stringify(explicit[0])}`, [{ path: `modes.${explicit[0]}.scheme` }]));

  const out: Record<string, ModeInfo> = {};
  let order = 0;
  for (const name of modeNames) {
    const path = `modes.${name}`;
    const pathSegs = ["modes", name];
    const we = w[name];
    const values = valuesOf[name]!;
    const extra = { ...(we?.pad !== undefined && { pad: we.pad }), ...(we?.flip !== undefined && { flip: we.flip }) };

    if (isOnOff(name)) {
      if (values.length > 1 && we?.values) messages.push(msg("build.mode-on-off-mixed", `${path}.values`, "true is mixed with value names: [true] declares an on/off mode alone", "write values: [true], or name every value"));
      if (name === "theme") messages.push(msg("name.reserved", path, '"theme" is the light/dark mode, not an on/off mode', "rename this mode (dense, compact)"));
      for (const k of ["default", "scheme"] as const)
        if (we?.[k] !== undefined) messages.push(msg("build.mode-on-off-key", `${path}.${k}`, `${k} is for a mode with named values: an on/off mode is off by default and has no values to ${k === "default" ? "default to" : "give a scheme"}`, `remove ${k}, or name the mode's values`));
      // bind (Q858): `bind: { true: "(prefers-contrast: more)" }` means on while the query holds and no attribute of the mode is set; an attribute always beats it
      let onBind: BindInfo | undefined;
      if (we?.bind && typeof we.bind === "object") {
        for (const [v, q] of Object.entries(we.bind)) {
          if (v !== "true") {
            messages.push(msg("build.mode-value-unknown", `${path}.bind.${v}`, `bind names ${JSON.stringify(v)}, and an on/off mode has one value to bind`, "write bind: { true: \"(query)\" }"));
            continue;
          }
          const d = parseBind(q);
          if (!d) messages.push(msg("build.mode-bind-query", `${path}.bind.${v}`, `${JSON.stringify(q)} is not a supported bind query`, `write one feature in parentheses: ${BIND_FEATURE_TEXT}`));
          else onBind = d;
        }
      }
      out[name] = { kind: "onOff", order: order++, ...(onBind !== undefined && { bind: onBind }), ...extra };
      continue;
    }

    const names_ = values as readonly string[];
    const unique: string[] = [];
    const seen = new Map<string, number>();
    names_.forEach((v, idx) => {
      if (we?.values !== undefined && RESERVED_VALUES.includes(v)) messages.push(msg("name.reserved", `${path}.values[${idx}]`, `${JSON.stringify(v)} is a registry key, not a value name`, `name the value for what it is; ${v} is set beside values (${name}: { values: [...], ${v}: ... })`));
      const k = kebab(v);
      const first = seen.get(k);
      if (first !== undefined) {
        if (we?.values !== undefined) { const t = clashText(v, names_[first]!, k); messages.push(msg("name.clash", formatPath([...pathSegs, "values", idx]), t.problem, t.fix, [{ path: formatPath([...pathSegs, "values", first]) }])); }
      } else {
        seen.set(k, idx);
        unique.push(v);
      }
    });
    let def = we?.default ?? unique[0]!;
    if (!unique.includes(def)) {
      messages.push(msg("build.mode-default-unknown", `${path}.default`, `default ${JSON.stringify(def)} is not one of the values (${unique.join(", ")})`, "name one of the values, or add it to values"));
      def = unique[0]!;
    }

    // scheme: the theme mode takes light and dark by name unless written, and every value needs one
    const isTheme = name === themeMode;
    if (isTheme && we?.pad === true) messages.push(msg("build.mode-pad-theme", `${path}.pad`, `pad: true on the theme mode ${JSON.stringify(name)}: padding is unread properties that make WebKit's mode flip cheaper, and it slows the theme flip (13.9 to 15.3 ms), so the theme mode can't be padded`, "remove pad, or write pad: false"));
    let scheme: Record<string, "light" | "dark"> | undefined;
    if (isTheme) {
      scheme = { ...Object.fromEntries(unique.filter((v) => v === "light" || v === "dark").map((v) => [v, v as "light" | "dark"])), ...we?.scheme };
      const lacking = unique.filter((v) => scheme![v] === undefined);
      if (lacking.length > 0) messages.push(msg("build.mode-scheme-value", we ? `${path}.scheme` : path, `the theme mode needs scheme: ${list(lacking)} ${lacking.length > 1 ? "have" : "has"} none (only light and dark are known by name)${we ? "" : "; the mode is implied by a token table"}`, `write modes.${name}.scheme: { ${lacking.map((v) => `${v}: "light" | "dark"`).join(", ")} }`));
    }
    for (const k of Object.keys(we?.scheme ?? {})) if (!unique.includes(k)) messages.push(msg("build.mode-value-unknown", `${path}.scheme.${k}`, `scheme names ${JSON.stringify(k)}, which is not a value of ${name}`, `name one of ${unique.join(", ")}`));
    if (scheme) for (const k of Object.keys(scheme)) if (!unique.includes(k)) delete scheme[k];

    // bind: the theme mode keeps its OS binding for light and dark unless `bind: false`; a written bind adds to it and wins a clash
    const bind: Record<string, BindInfo> = {};
    if (isTheme && we?.bind !== false)
      for (const v of unique) if ((v === "light" || v === "dark") && v !== def) bind[v] = { feature: "prefers-color-scheme", value: v };
    if (we?.bind && typeof we.bind === "object") {
      for (const [v, q] of Object.entries(we.bind)) {
        if (!unique.includes(v)) {
          messages.push(msg("build.mode-value-unknown", `${path}.bind.${v}`, `bind names ${JSON.stringify(v)}, which is not a value of ${name}`, `name one of ${unique.join(", ")}`));
          continue;
        }
        const d = parseBind(q);
        if (!d) messages.push(msg("build.mode-bind-query", `${path}.bind.${v}`, `${JSON.stringify(q)} is not a supported bind query`, `write one feature in parentheses: ${BIND_FEATURE_TEXT}`));
        else if (v === def) messages.push(msg("build.mode-bind-default", `${path}.bind.${v}`, `bind names the default value ${JSON.stringify(def)}: it is in force with no attribute already`, "bind the other values, or change default"));
        else bind[v] = d;
      }
    }
    // bind order is `values` order: the later of two matching values wins
    const ordered: Record<string, BindInfo> = {};
    const byQuery = new Map<string, string>();
    for (const v of unique) {
      const d = bind[v];
      if (!d) continue;
      ordered[v] = d;
      const k = `${d.feature}:${d.value}`;
      const first = byQuery.get(k);
      if (first !== undefined) messages.push(msg("build.mode-bind-overlap", `${path}.bind.${v}`, `values ${JSON.stringify(first)} and ${JSON.stringify(v)} are both bound to (${d.feature}: ${d.value}): ${JSON.stringify(v)}, the later in values, wins`, "bind one of them to another query, or reorder values to change the winner", [{ path: `${path}.bind.${first}` }]));
      byQuery.set(k, v);
    }
    out[name] = {
      kind: "values",
      values: unique,
      default: def,
      order: order++,
      ...(Object.keys(ordered).length > 0 && { bind: ordered }),
      ...(scheme && Object.keys(scheme).length > 0 && { scheme }),
      ...extra,
    };
  }
  return out;
}

// ---- states

type StateEntry = readonly StateMember[] | { as?: string; guard?: StateMember; native?: "outside"; members: readonly StateMember[] };
const flat = (v: string): string => v.toLowerCase().replace(/[-_]/g, "");
const membersOf = (e: StateEntry): readonly StateMember[] => (Array.isArray(e) ? e : (e as { members: readonly StateMember[] }).members);
const detail = (e: StateEntry) => (Array.isArray(e) ? {} : (e as { as?: string; guard?: StateMember; native?: "outside" }));

/**
 * The core state each aria attribute (with its value) sits at when a member names it (ADR 0004 decision 7: an aria member sits where its
 * state does): the grammar's `STATE_ARIA` forms, plus `aria-current` and `aria-invalid` (any value). Any other attribute (`aria-busy`)
 * is no core state's, so it is in the base band, at its unowned place after `autofill`.
 */
export const ARIA_ATTRIBUTE_STATE: Readonly<Record<string, string>> = { current: "current", invalid: "invalid" };
interface Rank {
  band: number;
  position: number;
}
const rankOfCore = (s: string): Rank => ({ band: BANDS.indexOf(CORE_STATE_BANDS[s]!), position: CORE_POSITION[s]! });
/** A member no core state owns (`data`, `class`, another `aria`): the base band's last place, after `autofill` (S0 §4.1, Q876). */
const BASE_UNOWNED: Rank = { band: 0, position: positionsIn("base") };
const later = (a: Rank, b: Rank): Rank => (b.band > a.band || (b.band === a.band && b.position > a.position) ? b : a);
const attrPairs = (v: NonNullable<StateMember["aria"]>, whenBare: string): [string, string][] =>
  typeof v === "string" ? [[v, whenBare]] : Array.isArray(v) ? (v as readonly string[]).map((a) => [a, whenBare] as [string, string]) : Object.entries(v as Record<string, string | undefined>).map(([a, x]) => [a, x ?? whenBare] as [string, string]);

function buildStates(written: Raw["states"], messages: Message[]): StateInfo[] {
  const merged = (written ?? {}) as Record<string, StateEntry | undefined>;
  const coreSet = new Set<string>(CORE_STATES);
  const out: StateInfo[] = CORE_STATES.map((name) => {
    const e = merged[name];
    const d = e ? detail(e) : {};
    if ("as" in d && d.as !== undefined) messages.push(msg("build.state-as", `states.${name}.as`, `${name} is a core state and keeps its own band and position, so it takes no as (as is for aliases)`, "remove as, or declare an alias under another name with as"));
    return { name, core: true, band: CORE_STATE_BANDS[name]!, position: CORE_POSITION[name]!, ...(e && membersOf(e).length > 0 && { members: membersOf(e) }), ...(d.guard && { guard: d.guard }), ...(d.native && { native: d.native }) };
  });

  // what a core state's added members cover: a `data` or `class` member written there sits at that state
  const owned = new Map<string, string>();
  for (const s of CORE_STATES) for (const m of merged[s] ? membersOf(merged[s]!) : []) if (m.state === undefined) owned.set(JSON.stringify(m), s);

  const aliases = Object.entries(merged).filter(([n, e]) => e !== undefined && !coreSet.has(n));
  const aliasNames = new Set(aliases.map(([n]) => n));
  const resolved = new Map<string, Rank | null>();
  const resolving: string[] = [];
  const rankOfAlias = (name: string): Rank | null => {
    if (resolved.has(name)) return resolved.get(name)!;
    if (resolving.includes(name)) {
      messages.push(msg("build.state-cycle", `states.${name}`, `alias ${JSON.stringify(name)} reaches itself through ${list([...resolving.slice(resolving.indexOf(name)), name])}`, "remove the member that closes the loop"));
      return null;
    }
    resolving.push(name);
    const e = merged[name]!;
    const d = detail(e);
    let rank: Rank | null = null;
    if (d.as !== undefined && (coreSet.has(d.as) || aliasNames.has(d.as))) {
      // directly after what `as` names: a core state (half a place after it) or another alias (half the rest of the way); two aliases naming one `as` tie (Q1258, Q1261)
      const after = coreSet.has(d.as) ? rankOfCore(d.as) : rankOfAlias(d.as);
      if (after) {
        const base = Math.floor(after.position);
        rank = { band: after.band, position: after.position + (base + 1 - after.position) / 2 };
      }
    }
    else {
      membersOf(e).forEach((m, idx) => {
        let r: Rank | null = BASE_UNOWNED;
        if (m.state !== undefined) {
          if (coreSet.has(m.state)) r = rankOfCore(m.state);
          else if (aliasNames.has(m.state)) r = rankOfAlias(m.state);
          else {
            messages.push(msg("build.state-member", `states.${name}[${idx}].state`, `member state ${JSON.stringify(m.state)} is neither a core state nor an alias`, `name a core state (${CORE_STATES.slice(0, 6).join(", ")}, …) or an alias declared in states`));
            r = null;
          }
        } else if (m.aria !== undefined) {
          // each attribute at its state, an attribute no core state owns at the base band's unowned place; the member at the latest (step 144)
          for (const [a, v] of attrPairs(m.aria, "true")) {
            const s = STATE_ARIA[`${a}=${v}`] ?? ARIA_ATTRIBUTE_STATE[a];
            const at = s ? rankOfCore(s) : BASE_UNOWNED;
            r = r ? later(r, at) : at;
          }
        } else if (m.data !== undefined || m.class !== undefined) {
          const s = owned.get(JSON.stringify(m));
          r = s ? rankOfCore(s) : BASE_UNOWNED;
        }
        // seeded with the first member, not the unowned place: an alias of a base core state sits at that state (Fable, step 144)
        if (r) rank = rank ? later(rank, r) : r;
      });
    }
    resolving.pop();
    resolved.set(name, rank);
    return rank;
  };

  for (const [name, e] of aliases) {
    const core = CORE_STATES.find((c) => flat(c) === flat(name));
    if (core) {
      messages.push(msg("build.state-core", `states.${name}`, `${JSON.stringify(name)} is the core state ${core}: an alias can't redefine it`, `write ${core} to extend it, or name the alias for what it is`));
      continue;
    }
    const d = detail(e!);
    if (d.as !== undefined && !coreSet.has(d.as) && !aliasNames.has(d.as)) messages.push(msg("build.state-as", `states.${name}.as`, `as ${JSON.stringify(d.as)} is neither a core state nor an alias: as names the state this alias sorts directly after`, `write a core state (${CORE_STATES.slice(0, 6).join(", ")}, …) or an alias declared in states`));
    const r = rankOfAlias(name) ?? BASE_UNOWNED;
    out.push({ name, core: false, band: BANDS[r.band]!, position: r.position, ...(d.as !== undefined && (coreSet.has(d.as) || aliasNames.has(d.as)) && { as: d.as }), ...(d.guard && { guard: d.guard }), members: membersOf(e!) });
  }
  return out;
}

/**
 * The names a `hover:`-style prefix or a condition could read two ways (ADR 0007 decision 4's one namespace, ADR 0004 decision 5, M1.T5.S12), compared in their kebab form (`reducedMotion` is `reduced-motion`):
 * an alias against the theme's breakpoints, its declared containers, the env values and the listed mode values; and a breakpoint or a declared container against the core states and the env values (Q914; against an alias it is the alias's message).
 * Containers a component establishes and container sizes are not in it (Q913); a mode value may share a name with a breakpoint, a size or another mode's value (Q417's `name=value`). The generated `brand` mode's values are brand names.
 * Core states are `build.state-core`'s, a direction the shape check's. Rest of ADR 0007 decision 4's list (the `max-`, `only-`, `group-` prefixes against the namespace, utility-family names) is the utilities step's.
 */
function checkNamespace(raw: Raw, context: Context, messages: Message[]): void {
  const first = (m: Map<string, string>, name: string, what: string): void => void (m.has(kebab(name)) || m.set(kebab(name), what));
  const declared = Object.keys((raw.containers ?? {}) as object).filter((c) => !c.startsWith("$"));
  const env = new Map<string, string>();
  for (const e of ENV) first(env, e, `the env value ${JSON.stringify(e)}`);
  const aliases = context.vocabulary.states.filter((s) => !s.core);
  const reads = new Map<string, string>(env);
  for (const b of context.breakpoints) first(reads, b.name, `the breakpoint ${JSON.stringify(b.name)}`);
  for (const c of declared) first(reads, c, `the container ${JSON.stringify(c)}`);
  for (const [m, info] of Object.entries(context.modes)) if (info.kind === "values" && info.generated !== true) for (const v of info.values) first(reads, v, `the value ${JSON.stringify(v)} of the mode ${JSON.stringify(m)}`);
  const why = "breakpoint, container, alias, state, env and mode-value names share one namespace";
  for (const s of aliases) {
    const owner = reads.get(kebab(s.name));
    if (owner !== undefined) messages.push(msg("name.clash", `states.${s.name}`, `the alias ${JSON.stringify(s.name)} is also ${owner}: ${why}`, "rename the alias"));
  }
  const states = new Map<string, string>(env);
  for (const s of context.vocabulary.states) if (s.core) first(states, s.name, `the core state ${JSON.stringify(s.name)}`); // an alias against a breakpoint or container is told once, at the alias
  const prefixes: [string, string, string][] = [...context.breakpoints.map((b) => [b.name, `breakpoints.${b.name}`, "breakpoint"] as [string, string, string]), ...declared.map((c) => [c, `containers.${c}`, "container"] as [string, string, string])];
  for (const [name, path, what] of prefixes) {
    const owner = states.get(kebab(name));
    if (owner !== undefined) messages.push(msg("name.clash", path, `the ${what} ${JSON.stringify(name)} is also ${owner}: a prefix such as ${kebab(name)}: would read two things (${why})`, `rename the ${what}`));
  }
}

// ---- the context

/**
 * Builds the context from what the raw theme writes, with `implied` (M1.T2.S10) under it. The one merge rule: a written `breakpoints`
 * replaces the implied set; a written container replaces the implied one of its name; a mode's implied `values` are overridden key by key
 * (see `buildModes`). `extras` is what the subsystems' settings put in the context (`settingsContext`: the font faces). States are never implied. `kinds` and `axes` are later steps'; `rootSize` is 16 and `queryUnit` px unless written.
 */
export function buildContext(raw: Raw, implied?: ImpliedRegistry, extras: Partial<Context> = {}): BuiltContext {
  const messages: Message[] = [];
  const rootSize = raw.rootSize ?? 16;
  const containers = { ...(implied?.containers as object), ...Object.fromEntries(componentContainers(raw).map((n) => [n, {}])), ...(raw.containers as object) } as Raw["containers"];
  const context: Context = {
    breakpoints: buildBreakpoints(raw.breakpoints ?? implied?.breakpoints, messages),
    containers: buildContainers(Object.keys(containers ?? {}).length > 0 ? containers : undefined, rootSize, messages, byName(raw)),
    modes: buildModes(raw.modes, implied?.modes, messages),
    vocabulary: { states: buildStates(raw.states, messages), pseudoElements: [...PSEUDOS] },
    kinds: [],
    axes: {},
    fontFaces: [],
    rootSize,
    queryUnit: raw.queryUnit ?? "px",
    ...(raw.external?.prefix !== undefined && { external: { prefix: raw.external.prefix } }),
    ...extras,
  };
  checkNamespace(raw, context, messages);
  return { context, messages };
}
