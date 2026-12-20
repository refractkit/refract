// Bands, positions, `not` and duplicates (ADR 0004 d4–d7; plan M1.T5.S2; spec docs/steps/139-m1-t5-s0-components-spec.md §3, §4.1;
// step 141): each composed entry's place for the comparator (its latest state's band and position, the env layer of an accessibility
// `env`), `not: ["disabled"]` on the hover and active entries of a part that has a disabled entry (Q238, Q870), two authored entries of
// one identity (`condition.duplicate`) and a `before` / `after` with no `content` (A0004.2). The order pass (T5.S3) sorts on these keys.
import { STATE_ARIA } from "../grammar/conditions.js";
import { widthPx } from "../grammar/width.js";
import { boundPx } from "./bound-px.js";
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import type { Composed, ComposedPart, Entry } from "./components.js";
import { canonicalize, conditionKey, conditionText } from "./condition.js";
import { ARIA_ATTRIBUTE_STATE } from "./context.js";
import { BANDS } from "./types.js";
import type { Condition, Context, StateInfo, Subject, Within } from "./types.js";

const msg = (code: Code, path: string, problem: string, fix: string): Message => ({ code, level: CODES[code].level, path, problem, fix });

/** Where an entry sorts (S0 §4.1): `layer` 1 for an accessibility `env` (Q869), then the band (0–3) and the position in it. */
export interface Place {
  readonly layer: 0 | 1;
  readonly band: number;
  readonly position: number;
}
const A11Y_ENV = new Set(["reduced-motion", "motion-safe", "forced-colors", "more-contrast"]);
/** A key no state owns (`data`, another `aria`, a state the vocabulary lacks): the base band's last place, after `autofill`. */
const BASE_LAST = (states: readonly StateInfo[]) => ({ band: 0, position: Math.max(-1, ...states.filter((s) => s.core && s.band === "base").map((s) => s.position)) + 1 });

/** A state's rank for the C13 string's "states in state order": band, then position, then the name. */
export const stateRank = (context: Context) => (name: string): number => {
  const s = context.vocabulary.states.find((x) => x.name === name);
  return s ? BANDS.indexOf(s.band) * 100 + s.position : 0;
};
/** The text options a message about a component's entry prints its condition with (C13: state order, on/off axes). */
export const textOptions = (context: Context, component?: string) => ({ rank: stateRank(context), axes: context.axes, ...(component !== undefined && { component }) });

/** The states that list an `aria` pair as a member (a theme's or a preset's addition): the pair sits where the latest of them sits. */
function ariaMembers(a: string, v: string, states: readonly StateInfo[]): StateInfo[] {
  return states.filter((s) =>
    (s.members ?? []).some((m) => {
      const x = m.aria;
      if (x === undefined) return false;
      if (typeof x === "string") return x === a && v === "true";
      if (Array.isArray(x)) return (x as readonly string[]).includes(a) && v === "true";
      const w = (x as Readonly<Record<string, string | undefined>>)[a];
      return a in (x as object) && (w ?? "true") === v;
    }),
  );
}

/** The place of a condition: its latest state anywhere (own `all` and `any`, `has`, `within`, `within.has`; `not` never counts). */
export function placeOf(c: Condition, context: Context): Place {
  const states = context.vocabulary.states;
  const rank = (name: string) => {
    const s = states.find((x) => x.name === name);
    return s ? { band: BANDS.indexOf(s.band), position: s.position } : BASE_LAST(states);
  };
  let best = { band: 0, position: -1 };
  const take = (r: { band: number; position: number }) => {
    if (r.band > best.band || (r.band === best.band && r.position > best.position)) best = r;
  };
  const aria = (m: Readonly<Record<string, string>> | undefined) => {
    for (const [a, v] of Object.entries(m ?? {})) {
      // `aria-current` / `aria-invalid` sit at their state for a value that turns it on, never for "false"
      const s = STATE_ARIA[`${a}=${v}`] ?? (v !== "false" ? ARIA_ATTRIBUTE_STATE[a] : undefined);
      const owners = ariaMembers(a, v, states);
      if (!s && owners.length === 0) take(BASE_LAST(states));
      if (s) take(rank(s));
      for (const o of owners) take(rank(o.name));
    }
  };
  const subject = (s: Subject | undefined) => {
    if (!s) return;
    for (const x of [...(s.state?.all ?? []), ...(s.state?.any ?? [])]) take(rank(x));
    aria(s.aria as Readonly<Record<string, string>> | undefined);
    subject((s as Within).has);
  };
  subject(c);
  if (c.data && Object.keys(c.data).length > 0) take(BASE_LAST(states));
  subject(c.has);
  subject(c.within);
  const layer = (c.env ?? []).some((e) => typeof e === "string" && A11Y_ENV.has(e)) ? 1 : 0;
  return { layer, ...best };
}

/** The states an alias holds, through nested aliases (its `state` members). */
export function holds(name: string, states: readonly StateInfo[], seen: string[] = []): string[] {
  const s = states.find((x) => x.name === name);
  if (!s || s.core || seen.includes(name)) return [name];
  return [name, ...(s.members ?? []).flatMap((m) => (m.state !== undefined ? holds(m.state, states, [...seen, name]) : []))];
}

export interface Placed extends Composed {
  /** This entry's state is an `any` or alias holding `hover`/`active` on a part with a disabled entry (see `PlacedPart.negatesDisabled`). */
  readonly negatesDisabled?: true;
  readonly place: Place;
  /** The identity as written (S0 §3: before `not` is added); `condition` may hold the added `not`. */
  readonly identity: string;
}
export interface PlacedPart extends Omit<ComposedPart, "entries"> {
  readonly entries: readonly Placed[];
  /** An `any` or an alias holding `hover`/`active` sits on a part with a disabled entry: the printer negates `disabled` on its hover half (Q870, Q496). */
  readonly negatesDisabled?: true;
}

export const POINTER = ["hover", "active"];
/**
 * Places every composed entry and adds `not: ["disabled"]` where S0 §4.1 says (own `state.all` only; `has`/`within` reads keep theirs), per
 * box: a `disabled` entry on `::before` touches only the `::before` entries (Q878).
 */
export function placeParts(parts: readonly ComposedPart[], context: Context): PlacedPart[] {
  const states = context.vocabulary.states;
  return parts.map((p) => {
    const disabledBoxes = new Set(p.entries.filter((e) => e.condition.state?.all?.includes("disabled")).map((e) => e.condition.pseudo ?? ""));
    let negates = false;
    const entries = p.entries.map((e): Placed => {
      const place = placeOf(e.condition, context);
      const identity = conditionKey(e.condition);
      if (!disabledBoxes.has(e.condition.pseudo ?? "")) return { ...e, place, identity };
      const st = e.condition.state;
      const ownDisabled = st?.all?.includes("disabled") ?? false;
      const viaAlias = [...(st?.all ?? []), ...(st?.any ?? [])].some((s) => !POINTER.includes(s) && holds(s, states).some((h) => POINTER.includes(h)));
      const viaAny = !ownDisabled && ((st?.any ?? []).some((s) => POINTER.includes(s)) || viaAlias);
      if (viaAny) negates = true;
      if (!st?.all?.some((s) => POINTER.includes(s)) || ownDisabled || st.not?.includes("disabled")) return { ...e, place, identity, ...(viaAny && { negatesDisabled: true as const }) };
      const condition = canonicalize({ ...e.condition, state: { ...st!, not: [...(st!.not ?? []), "disabled"] } } as Condition);
      return { ...e, condition, place, identity, ...(viaAny && { negatesDisabled: true as const }) };
    });
    return { ...p, entries, ...(negates ? { negatesDisabled: true as const } : {}) };
  });
}

/** Two authored entries of one part or one mixin with one identity (A0004.4, A0004.6): `condition.duplicate` at the later one. */
export function findDuplicates(entries: readonly Entry[], context: Context): Message[] {
  const out: Message[] = [];
  const seen = new Map<string, Entry>();
  for (const e of entries) {
    const component = e.owner.kind === "part" ? e.owner.path.slice("components.".length) : undefined;
    const k = `${e.owner.path}\u0000${e.part ?? ""}\u0000${conditionKey(e.condition)}`;
    const first = seen.get(k);
    if (!first) {
      seen.set(k, e);
      continue;
    }
    const text = conditionText(e.condition, textOptions(context, component));
    const depth = e.condition.within?.depth !== first.condition.within?.depth ? " (they differ only in within.depth, a print setting that is not part of the condition)" : "";
    out.push({ ...msg("condition.duplicate", e.source, `this entry (${text}) is the same entry as ${first.source}: one condition, written twice${depth}`, `merge the two into ${first.source}`), sources: [{ path: first.source }] });
  }
  return out;
}

/**
 * The checks of an entry's width range that need the theme's breakpoints (ADR 0002 decision 13, Q1016): a literal width equal to a declared breakpoint is a note
 * naming it; a range whose min is not below its max, or `max` 0, matches no width (`condition.range-empty`); a min of 0 holds everywhere (a note). A bound is read in px.
 */
export function rangeChecks(entries: readonly Entry[], context: Context, applied: ReadonlyMap<string, unknown> = new Map()): Message[] {
  const out: Message[] = [];
  for (const e of entries) {
    const at = e.condition.at;
    if (at === undefined) continue;
    // an entry `apply` wrote: the note says the prefix to write (`md:`), not the key
    const inApply = [...applied.keys()].some((p) => e.source === p || e.source.startsWith(`${p}.`) || e.source.startsWith(`${p}[`));
    const lo = at.min === undefined ? undefined : boundPx(at.min, context);
    const hi = at.max === undefined ? undefined : boundPx(at.max, context);
    const written = conditionText(e.condition, textOptions(context));
    if (hi === 0 || (lo !== undefined && hi !== undefined && lo >= hi)) {
      out.push(msg("condition.range-empty", e.source, `${written}: the range matches no width (${at.min !== undefined && at.max !== undefined ? `min ${JSON.stringify(at.min)} is not below max ${JSON.stringify(at.max)}` : `max ${JSON.stringify(at.max)} is 0`}); a max is exclusive`, "write a min below the max"));
      continue;
    }
    if (at.min !== undefined && lo === 0 && widthPx(at.min) !== undefined) out.push(msg("condition.literal-width-zero", e.source, `${JSON.stringify(at.min)} as a minimum holds at every width`, "write the declarations in css"));
    for (const side of ["min", "max"] as const) {
      const w = at[side];
      const bp = w === undefined || widthPx(w) === undefined ? undefined : context.breakpoints.find((b) => b.px === widthPx(w));
      if (bp === undefined) continue;
      const name = side === "min" ? (inApply ? `${bp.name}:` : JSON.stringify(bp.name)) : inApply ? `max-${bp.name}:` : JSON.stringify(`max-${bp.name}`);
      out.push(msg("condition.literal-width-is-breakpoint", e.source, `${JSON.stringify(w)} is the width of the breakpoint ${JSON.stringify(bp.name)}`, `write ${name}`));
    }
  }
  return out;
}

const NEEDS_CONTENT = ["before", "after"];
/** `before` and `after` must set `content` once composed (A0004.2): in the entry with no condition but the pseudo-element. */
export function pseudoContent(parts: readonly ComposedPart[]): Message[] {
  const out: Message[] = [];
  for (const p of parts)
    for (const name of NEEDS_CONTENT) {
      const all = p.entries.filter((e) => e.condition.pseudo === name);
      if (all.length === 0) continue;
      const base = all.find((e) => Object.keys(e.condition).length === 1);
      if (base?.declarations.some((d) => d.property === "content")) continue;
      out.push(
        msg(
          "build.pseudo-content",
          base?.source ?? all[0]!.source,
          `the ${name} pseudo-element of ${p.owner.kind === "global" ? p.owner.path : `${p.owner.path.slice("components.".length)}.${p.part}`} sets no content outside a condition, so it renders only where a conditioned entry sets one`,
          `set content in pseudo.${name}.css (content: '""' for a decorative box), or in a mixin it uses`,
        ),
      );
    }
  return out;
}
