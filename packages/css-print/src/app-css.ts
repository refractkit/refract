// What the helpers for an app's own CSS answer (ADR 0010 decisions 3 and 4), the one source for SCSS's `mode()`, `state()`, `alpha()`, `mix()` and styled-components' `mode.*`, `state.*`, `alpha`, `mix`: the
// selectors that set each mode value, the queries it is bound to, the selector templates that say which setter is nearest, a state's selectors and the colour functions' CSS.
import { className } from "@refractkit/core/adapter";
import type { Core, ModeInfo, Rule, ThemeModel } from "@refractkit/core/adapter";
import { boundBy, modeSelector, printPartRule, printUtilityRule, setsSelectors } from "./selectors.js";
import type { Mode } from "./selectors.js";

/** The query a value is bound to, as a utility's mode prefix prints it (without `@media `). */
export function boundQuery(model: ThemeModel, prefix: string, mode: string, value: Mode): string {
  const rule = { owner: { kind: "utility", path: "utilities.x", selector: ".x" }, condition: { mode: { [mode]: value } }, declarations: [], source: "app" } as unknown as Rule;
  // the one wrapper of a mode's utility is its bound `@media`
  return printUtilityRule(rule, { ...model, rules: [] }, prefix).find((p) => p.wrappers.length > 0)!.wrappers[0]!.slice(7);
}

export interface AppValue {
  /** As the attribute spells it (kebab; `"true"`, `"false"` for an on/off mode). */
  key: string;
  /** The selector of an element that sets it with the mode's attribute. */
  selector: string;
  /** The query it is bound to. */
  media?: string;
  /**
   * The parts whose `sets` fixes it, each matching only where the part's value is the one in force: the mode's own attribute on the same element beats a `sets` (the tokens print the value blocks after it), and a
   * conditioned `sets` beats an unconditioned one (printed after it).
   */
  sets: string[];
}
export interface AppMode {
  name: string;
  attribute: string;
  /** The default value's key. */
  default: string;
  values: AppValue[];
}

/** The theme's modes, without the generated `brand` (as in the manifest). */
export function appModes(model: ThemeModel, core: Core, prefix: string): AppMode[] {
  return Object.entries(model.context.modes)
    .filter(([, info]: [string, ModeInfo]) => info.generated !== true)
    .map(([name, info]) => {
      const values: readonly Mode[] = info.kind === "values" ? info.values : [false, true];
      const key = (v: Mode): string => (typeof v === "string" ? core.kebab(v) : String(v));
      const attribute = core.modeAttributeName(name, { prefix });
      const guarded = (value: Mode): string[] => {
        const beating = values.filter((v) => v !== value).flatMap((v) => setsSelectors(model, prefix, name, v, true));
        return [false, true].flatMap((conditioned) =>
          setsSelectors(model, prefix, name, value, conditioned).map((s) => `${s}:where(:not(${[`[${attribute}]`, ...(conditioned ? [] : beating)].join(", ")}))`),
        );
      };
      return {
        name,
        attribute,
        default: key(info.kind === "values" ? info.default : false),
        values: values.map((v) => ({
          key: key(v),
          selector: modeSelector(core, prefix, name, v),
          ...(boundBy(info, v) !== undefined && { media: boundQuery(model, prefix, name, v) }),
          sets: guarded(v),
        })),
      };
    });
}

// The nearest setter wins, as a selector can say it: `d` sets the value, `o` sets another, and an ancestor is a setter further out, so `d o` is another value inside this one. Three levels say which is nearest.
/** A value that is not the default: at or below `d` with no `o` nearer, and again below `d o d`. Two selectors. */
export const nearestValue = (d: string, o: string): string[] => [`&:where(${d}, ${d} *):not(:where(${d} ${o}, ${d} ${o} *))`, `&:where(${d} ${o} ${d}, ${d} ${o} ${d} *)`];
/** The default of a mode bound to nothing: everywhere but where another value is nearest, so one selector says where nothing sets it too. */
export const nearestDefault = (d: string, o: string): string => `&:not(:where(${o}, ${o} *):not(:where(${o} ${d}, ${o} ${d} *))):not(:where(${o} ${d} ${o}, ${o} ${d} ${o} *))`;
/** Where nothing sets the mode: `any` is every setter of it. */
export const whereNotSet = (any: string): string => `&:not(:where(${any}, ${any} *))`;

/** Relative colour, the alpha replaced. */
export const alphaText = (colour: string, alpha: string): string => `oklch(from ${colour} l c h / ${alpha})`;
export const mixText = (a: string, pct: string, b: string): string => `color-mix(in oklch, ${a} ${pct}, ${b})`;

/** The states core guards against `disabled` itself (core's `POINTER`). */
const POINTER = ["hover", "active"];

export interface AppState {
  /** As it is printed (kebab). */
  name: string;
  /** One entry, or two for an alias of hover and other members (the others, then hover in its query). `selector` is the part's whole `:where(…)`; `media` is the query without `@media `. */
  halves: { selector: string; media: string | null }[];
}

/** Every state the theme may use, as a part's rule has it: the printer's own selectors, on a part that has a disabled entry. */
export function appStates(model: ThemeModel, core: Core, prefix: string): AppState[] {
  const base = `.${className("x", { prefix, part: "root" })}`;
  return model.context.vocabulary.states.map((s) => {
    // the condition as core places it: `not: disabled` on hover and active, the flag on an alias that holds one
    const pointer = POINTER.includes(s.name);
    const rule = { owner: { kind: "part", path: "components.x" }, part: "root", condition: { state: { all: [s.name], ...(pointer && { not: ["disabled"] }) } }, declarations: [], source: "app", ...(!pointer && { negatesDisabled: true }) } as unknown as Rule;
    const halves = (printPartRule(rule, model.context, prefix) ?? []).map((p) => {
      if (!p.selector.startsWith(`${base}:where(`)) throw new Error(`${p.selector} is not one :where() on ${base}`);
      // a state's one wrapper is the hover `@media`
      return { selector: p.selector.slice(base.length), media: p.wrappers[0]?.slice(7) ?? null };
    });
    return { name: core.kebab(s.name), halves };
  });
}
