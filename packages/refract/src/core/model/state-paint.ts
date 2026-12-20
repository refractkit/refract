// Two component warnings about state paint (ADR 0004 decisions 5 and 7; plan M1.T5.S16), on the composed, placed parts and on the global elements:
// - `cascade.value-state-paint` (Q287, F4, Q929, Q930): the part's base and one of its state entries (interactive and selected bands; `disabled` is `cascade.disabled-paint`'s) set a paint
//   property, and an axis value sets it outside the state with no entry of its own under that state: the value paints, then gets the base's state paint. One warning per (value, state).
// - `cascade.hover-loses` (Q445, Q447, Q929): a base-band alias, `data` or `aria` entry sets a property the part's `hover` also sets; hover sits in a later band, so hover wins. One warning per entry.
// Both see a mixin's contributions on a part, not on an element (its `use` is not composed); a hover carried by a mixin is seen here and not by `resolve()` (Q932).
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { conditionText } from "./condition.js";
import type { Composed, ComposedPart } from "./components.js";
import { bare, camel, expand, paintOf, subset } from "./paint.js";
import { textOptions } from "./places.js";
import type { Placed, PlacedPart } from "./places.js";
import { BANDS } from "./types.js";
import type { Condition, Context, Declaration } from "./types.js";

const msg = (code: Code, path: string, problem: string, fix: string): Message => ({ code, level: CODES[code].level, path, problem, fix });
const BAND_SET = new Set([BANDS.indexOf("interactive"), BANDS.indexOf("selected")]);
/** Two properties that set the same longhand: equal, or one a shorthand of the other. */
const touches = (a: string, b: string): boolean => expand(a).includes(b) || expand(b).includes(a);
const keys = (c: Condition): string[] => Object.keys(c) as string[];
const last = (e: Placed, prop: string): Declaration | undefined => e.declarations.filter((d) => camel(d.property) === prop).pop();
const sameValue = (a: Placed, b: Placed, prop: string): boolean => { const x = last(a, prop), y = last(b, prop); return x !== undefined && y !== undefined && JSON.stringify(x.value) === JSON.stringify(y.value); };
const propsOf = (e: Placed): string[] => [...new Set(e.declarations.map((d) => camel(d.property)))];
const noState = (c: Condition): Condition => { const { state: _s, ...rest } = c; return rest as Condition; };
/** An entry on the part's own states alone: no key but `state` (a list, or an any-list), nothing else. */
const stateOnly = (c: Condition): boolean => keys(c).every((k) => k === "state") && ((c.state?.all?.length ?? 0) > 0 || (c.state?.any?.length ?? 0) > 0);
/** The state lists an own-state entry stands for: its `all` list as one, else each member of its `any` list. */
const nameSets = (c: Condition): string[][] => ((c.state?.all?.length ?? 0) > 0 ? [[...c.state!.all!]] : (c.state?.any ?? []).map((n) => [n]));
const holdsSet = (c: Condition, names: readonly string[]): boolean => names.every((n) => (c.state?.all ?? []).includes(n) || (c.state?.any ?? []).includes(n));
/** The two conditions' attribute maps never disagree on a value (so both can hold on one element). */
function together(a: Condition, b: Condition): boolean {
  for (const k of ["axis", "mode", "aria", "data"] as const) {
    const x = a[k] as Readonly<Record<string, unknown>> | undefined;
    const y = b[k] as Readonly<Record<string, unknown>> | undefined;
    for (const n of Object.keys(x ?? {})) if (y && n in y && y[n] !== x![n]) return false;
  }
  return JSON.stringify(a.pseudo) === JSON.stringify(b.pseudo);
}
/** A hover entry: its state list is exactly `hover`, or an any-list holding it; other keys (an axis value, `at`) may be there, a subject read may not. */
const isHover = (c: Condition): boolean => {
  if (c.has || c.within) return false;
  const st = c.state;
  return st !== undefined && ((st.all?.length === 1 && st.all[0] === "hover" && !st.any?.length) || (!st.all?.length && (st.any ?? []).includes("hover")));
};
const withProps = (own: readonly string[], theirs: (p: string) => string | undefined): string => own.map((p) => { const t = theirs(p); return t === undefined || t === p ? p : `${p} (hover sets ${t})`; }).join(", ");

/** The global elements as parts, each its own entries (no mixin composition), so the same checks read them. */
export function elementParts(entries: readonly { owner: ComposedPart["owner"]; condition: Condition; declarations: readonly Declaration[]; source: Composed["source"]; sets?: Composed["sets"] }[]): ComposedPart[] {
  const by = new Map<string, ComposedPart>();
  for (const e of entries) {
    if (e.owner.kind !== "global" || !e.owner.path.startsWith("globals.elements.")) continue;
    const p = by.get(e.owner.path) ?? { owner: e.owner, part: e.owner.path.slice("globals.elements.".length), entries: [] };
    by.set(e.owner.path, { ...p, entries: [...p.entries, { condition: e.condition, declarations: e.declarations, source: e.source, ...(e.sets && { sets: e.sets }), own: true, from: [] }] });
  }
  return [...by.values()];
}

export function statePaint(parts: readonly PlacedPart[], context: Context): Message[] {
  const out: Message[] = [];
  const declared = new Map(context.vocabulary.states.map((s) => [s.name, s]));
  for (const p of parts) {
    const element = p.owner.kind === "global";
    const component = element ? p.part : p.owner.path.slice("components.".length);
    const noun = element ? `element ${component}` : `${component}`;
    const texts = textOptions(context, element ? undefined : component);
    const base = p.entries.filter((e) => keys(bare(e.condition)).length === 0);
    const stateEntries = p.entries.filter((e) => BAND_SET.has(e.place.band) && stateOnly(bare(e.condition)) && !(bare(e.condition).state?.all ?? []).includes("disabled"));
    // 1. a value that inherits a state's paint (one warning per value and state set, listing the properties)
    for (const e of p.entries) {
      const c = e.condition;
      if (!c.axis || keys(c).some((k) => k !== "axis")) continue;
      const found = new Map<string, { own: string[]; theirs: Map<string, string> }>();
      for (const q of paintOf(e)) {
        const b = base.find((x) => propsOfTouch(x, q).length > 0);
        if (b === undefined || sameValue(e, b, q)) continue;
        for (const s of stateEntries)
          for (const names of nameSets(bare(s.condition))) {
            const hit = propsOfTouch(s, q);
            if (hit.length === 0) continue;
            if (p.entries.some((x) => x !== e && BAND_SET.has(x.place.band) && subset(c, bare(x.condition)) && holdsSet(bare(x.condition), names) && propsOfTouch(x, q).length > 0)) continue;
            const key = names.join("+");
            const f = found.get(key) ?? { own: [] as string[], theirs: new Map<string, string>() };
            if (!f.own.includes(q)) f.own.push(q);
            f.theirs.set(q, hit[0]!);
            found.set(key, f);
          }
      }
      for (const [state, f] of found) {
        const value = conditionText(c, texts);
        const list = [...f.own].sort().join(", ");
        const theirs = [...new Set(f.own.map((q) => f.theirs.get(q)!))].sort().join(", ");
        out.push(msg("cascade.value-state-paint", e.source, `${value} sets ${list} outside ${state}, and the part's ${state} sets ${theirs} with no ${value}:${state} entry: on ${state}, ${noun} in ${value} shows the part's ${state} paint`, `give ${value} its own ${state} entry for ${list}, or accept the part's ${state} paint`));
      }
    }
    // 2. a base-band alias, data or aria entry that hover overrides (one warning per entry)
    const hovers = p.entries.filter((e) => isHover(bare(e.condition)) && e.place.band >= BANDS.indexOf("interactive"));
    for (const e of p.entries) {
      const c = bare(e.condition);
      if (e.place.band !== 0 || c.has || c.within || c.state?.any || (e.condition.state?.not ?? []).length > 0) continue;
      const names: readonly string[] = c.state?.all ?? [];
      if (names.some((n) => !declared.has(n))) continue; // a name this theme doesn't declare (a skipped preset's): nothing to say about it
      const alias = names.filter((n) => !declared.get(n)!.core);
      const attrKind = Object.keys(c.data ?? {}).length > 0 ? "data" : Object.keys(c.aria ?? {}).length > 0 ? "aria" : undefined;
      if (alias.length === 0 && attrKind === undefined) continue;
      const lost = new Map<string, string>();
      for (const q of propsOf(e)) {
        for (const h of hovers) {
          if (h.place.layer !== e.place.layer || !together(c, bare(h.condition))) continue;
          const theirs = propsOf(h).find((x) => touches(x, q));
          if (theirs === undefined || sameValue(e, h, q)) continue;
          // an entry for the combination (this entry's keys, the hover's other keys, and hover alone beside this entry's states) already settles it
          const want = [...names, "hover"].sort().join();
          const combo = p.entries.some((x) => x !== h && x !== e && !x.condition.state?.any?.length && [...(x.condition.state?.all ?? [])].sort().join() === want && subset(noState(c), bare(x.condition)) && subset(noState(bare(h.condition)), bare(x.condition)) && propsOfTouch(x, q).length > 0);
          if (!combo) lost.set(q, theirs);
        }
      }
      if (lost.size === 0) continue;
      const text = conditionText(c, texts);
      const list = withProps([...lost.keys()].sort(), (q) => lost.get(q));
      let fix: string;
      if (alias.length > 0) fix = `give the state ${alias[0]} \`as: "active"\` so it sits after hover, or write the combination entry ${conditionText(canonical(c, "hover"), texts)}`;
      else {
        const a = attrKind === "data" ? c.data! : c.aria!;
        const name = Object.keys(a)[0]!;
        const val = a[name]!;
        const member = attrKind === "aria" ? (val === "true" ? `{ aria: "${name}" }` : `{ aria: { ${name}: "${val}" } }`) : val === "" ? `{ data: "${name}" }` : `{ data: { ${name}: "${val}" } }`;
        fix = `declare it as a state alias with \`as\` (\`states: { ${name}: { members: [${member}], as: "active" } }\`) and read it with \`state\``;
      }
      out.push(msg("cascade.hover-loses", e.source, `${text} sets ${list}, and hover also sets it: hover wins, so ${noun} in ${text} never shows it under hover (this entry sits in the base band, hover in the interactive one)`, fix));
    }
  }
  return out;
}
/** `c` with `name` added to its state list, for the fix text. */
const canonical = (c: Condition, name: string): Condition => ({ ...c, state: { ...c.state, all: [...(c.state?.all ?? []), name] } }) as Condition;
/** The properties of an entry that touch `q`. */
const propsOfTouch = (e: Placed, q: string): string[] => propsOf(e).filter((x) => touches(x, q));
