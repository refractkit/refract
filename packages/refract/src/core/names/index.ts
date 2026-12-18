// core's naming helper: case and prefix (ADR 0001 §5, ADR 0010 decision 6). Format-neutral: only the `--` and `data-` the grammar itself names.
// Every function takes the prefix last-but-optional; an empty prefix drops its segment. Exported from `./adapter` as `@experimental` named exports; S2 (M1.T4.S2) moves them onto `core`.
import { kebab } from "./kebab.js";

export { kebab };

/** Where a spelling takes its prefix and optional parts: bind once (S2: `core.names` from `ctx.prefix`). */
export interface NameOptions {
  prefix?: string;
  part?: string;
  condition?: string;
}
const pre = (prefix: string | undefined): string => (prefix === undefined || prefix === "" ? "" : `${prefix}-`);
const join = (prefix: string | undefined, ...parts: string[]): string => `${pre(prefix)}${parts.join("-")}`;

/** A path's segments: `a.b.600` -> `["a", "b", "600"]`. */
export const segments = (path: string): string[] => path.split(".");

/**
 * The camel form of one segment, for identifiers (A0010.13): `-` before a letter camelizes (`font-size` -> `fontSize`); `-` before a digit becomes `_` (`brand-600` -> `brand_600`, `1-5` -> `_1_5`);
 * `_` is kept; a leading digit gets `_` (`600` -> `_600`); other letters keep their case. Names never hold a space.
 */
export const camel = (name: string): string => {
  const c = name.replace(/-+([a-zA-Z])/g, (_, ch: string) => ch.toUpperCase()).replace(/-+(?=[0-9])/g, "_");
  return /^[0-9]/.test(c) ? `_${c}` : c;
};

/** A path as an identifier: its segments, each `camel`, joined by `.` (`colors.brand.600` -> `colors.brand._600`). */
export const identifier = (path: string): string => segments(path).map(camel).join(".");

/**
 * "A token: `--<prefix>-<path>`, path segments joined by `-` and kept as written (`--df-colors-brand-600`, `--df-typography-fontSize`)" (A0010.6).
 * The one speller: the uniqueness pass reads it, and a printer reuses it.
 */
export const variableName = (path: string, o: NameOptions = {}): string => `--${join(o.prefix, ...segments(path))}`;

/**
 * "A toggle: `--<prefix>-<mode>-<value>`" (A0010.6): mode and value as written (`--df-highContrast-on`); an on/off mode's two are `-on` and `-off` (pass `on`/`off` as the value). `--df-theme-dark`.
 */
export const toggleName = (mode: string, value: string, o: NameOptions = {}): string => `--${join(o.prefix, mode, value)}`;

/** "A rounded scale's unitless seed is a token like any other (`--<prefix>-typography-fontSize-px`)" (A0010.6): the token name of the scale's `px` step. */
export const pxSeedName = (scalePath: string, o: NameOptions = {}): string => variableName(`${scalePath}.px`, o);

/** "A component-local variable: `--<prefix>-<component>-<name>` (`iconButton`'s `gapX`: `--df-icon-button-gapX`)" (A0010.6): component kebab, name as written. */
export const componentVarName = (component: string, name: string, o: NameOptions = {}): string => `--${join(o.prefix, kebab(component), name)}`;

/** "A component mixin's: `--<prefix>-components-mixins-<mixin>-<name>`" (A0010.6, A0004.3): the mixin segment kebab like a component (Q740), the name as written. */
export const mixinVarName = (mixin: string, name: string, o: NameOptions = {}): string => `--${join(o.prefix, "components", "mixins", kebab(mixin), name)}`;

/** A condition's short string as a name part: component and part names kebab, non-name characters as `-` (`within sidebar.iconRoot` -> `within-sidebar-icon-root`). Throws when nothing is left. */
const conditionPart = (condition: string): string => {
  const c = kebab(condition.replace(/[^A-Za-z0-9_]+/g, "-")).replace(/-+/g, "-").replace(/^-+|-+$/g, "");
  if (c === "") throw new Error(`the condition ${JSON.stringify(condition)} has no name characters to print`);
  return c;
};

/**
 * "A generated part variable: `--_<prefix>-<component>-<part>-<property>[-<condition>]`, the component and part kebab-case, the property in kebab case, `<condition>` the condition's short string
 * with non-name characters as `-`" (A0010.6): `--_df-icon-button-header-cell-padding-inline`. `o.condition` adds the condition (names inside it kebab, Q739).
 */
export const partVarName = (component: string, part: string, property: string, o: NameOptions = {}): string =>
  `--_${join(o.prefix, kebab(component), kebab(part), kebab(property), ...(o.condition === undefined ? [] : [conditionPart(o.condition)]))}`;

/**
 * "Classes follow ADR 0004's grammar (`<prefix>-<component>[-<part>]`, the root part omitted)" (A0010.6): `df-icon-button`, `df-icon-button-header-cell`. Only a part named `root` is omitted (Q743);
 * a `$part` carrier keeps its segment.
 */
export const className = (component: string, o: NameOptions = {}): string => join(o.prefix, kebab(component), ...(o.part === undefined || o.part === "root" ? [] : [kebab(o.part)]));
/** The anchor is the component's root class name (A0004.1): no part. */
export const anchorName = (component: string, o: Pick<NameOptions, "prefix"> = {}): string => className(component, { ...(o.prefix !== undefined && { prefix: o.prefix }) });

/** "attributes are `data-<prefix>-<component>-<axis>`" (A0010.6): `data-df-icon-button-kind`. */
export const attributeName = (component: string, axis: string, o: NameOptions = {}): string => `data-${join(o.prefix, kebab(component), kebab(axis))}`;

/** "`data-<prefix>-<mode>`" (A0010.6): `data-df-theme`, kebab (`data-df-high-contrast`). */
export const modeAttributeName = (mode: string, o: NameOptions = {}): string => `data-${join(o.prefix, kebab(mode))}`;

/** "A keyframes name: `<prefix>-<name>` ... `df-spin`; with an empty prefix, the plain name" (A0010.6, Q504): the name as written (Q741, `df-fadeIn`). */
export const keyframesName = (name: string, o: NameOptions = {}): string => join(o.prefix, name);
