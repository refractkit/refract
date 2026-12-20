// The disabled-paint warning (ADR 0004 d7; plan M1.T5.S4; spec docs/steps/139-m1-t5-s0-components-spec.md §5; step 143): a part whose `disabled`
// entry sets a paint property while a selected-band entry sets another paint property `disabled` doesn't: under disabled the selected value
// would still show beside the disabled one. Runs on the composed, placed parts, so a used mixin's entries count.
// Q882 (step 143 review): a `disabled` entry counts for every selected entry its other keys are a subset of (`kind=soft:disabled` for
// `kind=soft:pressed`), and a combination entry clears a property when its condition is a subset of the entry's plus `disabled`
// (`pressed:disabled` clears `kind=soft:pressed`: the state band sorts first).
import { CODES } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { canonicalize, conditionText } from "./condition.js";
import { textOptions } from "./places.js";
import type { Placed, PlacedPart } from "./places.js";
import { BANDS } from "./types.js";
import type { Condition, Context } from "./types.js";

const SIDES = ["Top", "Right", "Bottom", "Left", "Inline", "Block", "InlineStart", "InlineEnd", "BlockStart", "BlockEnd"];
/** A paint shorthand's paint longhands (stylelint's shorthand-overrides idea): setting the shorthand sets them. */
const COVERS: Readonly<Record<string, readonly string[]>> = {
  background: ["backgroundColor", "backgroundImage"],
  border: ["borderColor", "borderTop", "borderRight", "borderBottom", "borderLeft", "borderInline", "borderBlock"],
  borderColor: ["borderTopColor", "borderRightColor", "borderBottomColor", "borderLeftColor", "borderInlineColor", "borderBlockColor"],
  borderTop: ["borderTopColor"],
  borderRight: ["borderRightColor"],
  borderBottom: ["borderBottomColor"],
  borderLeft: ["borderLeftColor"],
  borderInline: ["borderInlineStart", "borderInlineEnd", "borderInlineColor"],
  borderBlock: ["borderBlockStart", "borderBlockEnd", "borderBlockColor"],
  borderInlineStart: ["borderInlineStartColor"],
  borderInlineEnd: ["borderInlineEndColor"],
  borderBlockStart: ["borderBlockStartColor"],
  borderBlockEnd: ["borderBlockEndColor"],
  borderInlineColor: ["borderInlineStartColor", "borderInlineEndColor"],
  borderBlockColor: ["borderBlockStartColor", "borderBlockEndColor"],
  outline: ["outlineColor"],
  textDecoration: ["textDecorationColor"],
};
const PAINT = new Set([
  "color", "backgroundColor", "backgroundImage", "outlineColor", "boxShadow", "textShadow", "fill", "stroke", "textDecorationColor", "caretColor",
  "accentColor", ...Object.keys(COVERS), ...SIDES.map((s) => `border${s}Color`),
]);
export const camel = (p: string): string => p.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
/** Whether a CSS property paints (S0 §5): a colour, background, border colour, shadow or outline, or a shorthand holding one. `opacity` and `cursor` never do. */
export const isPaint = (property: string): boolean => PAINT.has(camel(property));
/** The properties a property sets, itself included, through every shorthand level. */
export const expand = (p: string): string[] => [p, ...(COVERS[p] ?? []).flatMap(expand)];
/** `q` shows under disabled unless disabled sets it, a shorthand of it, or every paint longhand of it. */
function covered(q: string, disabled: ReadonlySet<string>): boolean {
  const set = new Set([...disabled].flatMap(expand));
  if (set.has(q)) return true;
  const parts = COVERS[q] ?? [];
  return parts.length > 0 && parts.every((x) => covered(x, disabled));
}

const SELECTED = BANDS.indexOf("selected");
export const paintOf = (e: Placed): string[] => e.declarations.map((d) => camel(d.property)).filter(isPaint);
/** The condition without its `state.not` (the disabled negation the builder adds). */
export const bare = (c: Condition): Condition => {
  if (!c.state?.not) return c;
  const { not: _not, ...state } = c.state;
  const { state: _s, ...rest } = c;
  return canonicalize((Object.keys(state).length ? { ...rest, state } : rest) as Condition);
};
type Map1 = Readonly<Record<string, unknown>> | undefined;
const mapIn = (x: Map1, y: Map1) => Object.entries(x ?? {}).every(([k, v]) => y !== undefined && JSON.stringify(y[k]) === JSON.stringify(v));
/** Every key of `c` holds in `of` (maps by name, the state list as a set, other keys equal; `env` must be equal: another layer, review minor 8). */
export function subset(c: Condition, of: Condition): boolean {
  for (const k of Object.keys(c) as (keyof Condition)[]) {
    if (k === "state") continue;
    if (k === "axis" || k === "mode" || k === "aria" || k === "data") {
      if (!mapIn(c[k] as Map1, of[k] as Map1)) return false;
    } else if (JSON.stringify(c[k]) !== JSON.stringify(of[k])) return false;
  }
  if (JSON.stringify(c.env) !== JSON.stringify(of.env) || JSON.stringify(c.pseudo) !== JSON.stringify(of.pseudo)) return false;
  if (c.state?.any) return false;
  const all = new Set(of.state?.all ?? []);
  return (c.state?.all ?? []).every((s) => all.has(s));
}
/** A `disabled` entry: its own `state` is exactly `all: ["disabled"]`, no subject; other keys (axis, at, mode, pseudo) scope it. */
const isDisabledEntry = (c: Condition): boolean => {
  const b = bare(c);
  return JSON.stringify(b.state) === JSON.stringify({ all: ["disabled"] }) && !b.has && !b.within;
};
const plusDisabled = (b: Condition): Condition => canonicalize({ ...b, state: { ...b.state, all: [...(b.state?.all ?? []), "disabled"] } } as Condition);

export function disabledPaint(parts: readonly PlacedPart[], context: Context): Message[] {
  const out: Message[] = [];
  for (const p of parts) {
    const component = p.owner.path.slice("components.".length);
    const texts = textOptions(context, component);
    const disabledEntries = p.entries.filter((e) => isDisabledEntry(e.condition) && paintOf(e).length > 0);
    if (disabledEntries.length === 0) continue;
    for (const e of p.entries) {
      // already a combination, or negated by the builder (own hover/active with `not: [disabled]`, Q870): never shows under disabled
      if (e.place.band !== SELECTED || (e.condition.state?.all ?? []).includes("disabled") || (e.condition.state?.not ?? []).includes("disabled")) continue;
      const own = bare(e.condition);
      const ownWithDisabled = plusDisabled(own);
      // the disabled entries that hold wherever this entry does under disabled (their other keys a subset of its own; the same box and layer)
      const disabled = new Set(disabledEntries.filter((d) => subset(bare(d.condition), ownWithDisabled)).flatMap(paintOf));
      if (disabled.size === 0) continue;
      const combos = p.entries.filter((x) => x !== e && !isDisabledEntry(x.condition) && (x.condition.state?.all ?? []).includes("disabled") && subset(bare(x.condition), ownWithDisabled));
      const cleared = new Set(combos.flatMap(paintOf));
      const first = [...disabled].sort()[0]!;
      const text = conditionText(own, texts);
      // the combination as one condition: not for an `any` or a subject read (its `+ disabled` would read another element, or duplicate `disabled`)
      const combo = own.state?.any || own.has || own.within ? undefined : ownWithDisabled;
      for (const q of new Set(paintOf(e))) {
        if (covered(q, disabled) || covered(q, cleared)) continue;
        out.push({
          code: "cascade.disabled-paint",
          level: CODES["cascade.disabled-paint"].level,
          path: e.source,
          problem: `disabled sets ${first}, and ${text} sets ${q}, which disabled doesn't: a disabled ${component} in ${text} still shows ${text}'s ${q}`,
          fix: combo ? `add ${q} to disabled, or the entry ${conditionText(combo, texts)} setting ${q}` : `add ${q} to disabled`,
        });
      }
    }
  }
  return out;
}
