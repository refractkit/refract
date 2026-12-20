// core's naming helper (ADR 0001 §5, ADR 0010 decision 6, Q753, Q755). Two families, the smaller API: the neutral one (`segments`, `kebab`, `camel`, `identifier`) gives the segments of a path and the
// case functions, and an adapter of any language composes its own names from them; the CSS-family grammar (`variableName`, `toggleName`, ... `keyframesName`) stays here as exported conveniences, and spells every
// name kebab-case (`--df-text`), as CSS, SCSS and HTML do. A camelCase adapter (Swift, Kotlin) spells from `segments` and `camel`, and checks its own clashes. An empty prefix drops its segment.
// Exported from `./adapter` as `@experimental` named exports and on `core`.
import { kebab } from "./kebab.js";

export { kebab };

/** Where a spelling takes its prefix and optional parts: bind once (S2: `core.names` from `ctx.prefix`). */
export interface NameOptions {
  prefix?: string;
  part?: string;
  condition?: string;
  /** The variable namespaces by slot (`typography.fontSize` → `text`, `colors` → `color`; core's `namespaceTable`): `variableName` spells a path under a slot by its namespace. Absent: the path. */
  namespaces?: Readonly<Record<string, string>>;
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
 * "A token: `--<prefix>-<namespace>-<rest>`" (A0010.6, Q1013): the namespace (`o.namespaces`, by the longest slot key that is the path or a dot-prefix of it) replaces the domain and kind key, `<rest>` is the path below the slot,
 * every segment kebab-case (`--df-color-brand-600`, `--df-font-body`, `--df-text` for the slot itself, `--df-text-md`). A path under no slot, or no table, keeps its path (`--df-typography-font-size`).
 * The one speller: the uniqueness pass reads it, and a printer reuses it.
 */
export const variableName = (path: string, o: NameOptions = {}): string => {
  const table = o.namespaces;
  let slot = "";
  if (table !== undefined)
    for (const k of Object.keys(table)) if (k.length > slot.length && (path === k || path.startsWith(`${k}.`))) slot = k;
  if (slot === "") return `--${join(o.prefix, ...segments(path).map(kebab))}`;
  return `--${join(o.prefix, table![slot]!, ...segments(path.slice(slot.length + 1)).filter((x) => x !== "").map(kebab))}`;
};

/**
 * "A toggle: `--<prefix>-<mode>-<value>`" (A0010.6): mode and value kebab (`--df-high-contrast-on`, Q753, Q760); an on/off mode's two are `-on` and `-off` (pass `on`/`off` as the value). `--df-theme-dark`.
 */
/** The class that establishes a named container on any element: `<prefix>-cq-<name>` (Q429; the manifest's `containers.<name>.anchor` and the CSS free anchor). @experimental */
export const containerAnchorName = (name: string, o: Pick<NameOptions, "prefix"> = {}): string => join(o.prefix, "cq", kebab(name));

export const toggleName = (mode: string, value: string, o: NameOptions = {}): string => `--${join(o.prefix, kebab(mode), kebab(value))}`;

/** "A rounded scale's unitless seed is a token like any other (`--<prefix>-text-px`)" (A0010.6): the token name of the scale's `px` step. */
export const pxSeedName = (scalePath: string, o: NameOptions = {}): string => variableName(`${scalePath}.px`, o);

/** "A component-local variable: `--<prefix>-<component>-<name>` (`iconButton`'s `gapX`: `--df-icon-button-gap-x`)" (A0010.6, Q753): component and name kebab. */
export const componentVarName = (component: string, name: string, o: NameOptions = {}): string => `--${join(o.prefix, kebab(component), kebab(name))}`;

/** "A component mixin's: `--<prefix>-components-mixins-<mixin>-<name>`" (A0010.6, A0004.3): the mixin segment and the name kebab (Q740, Q753). */
export const mixinVarName = (mixin: string, name: string, o: NameOptions = {}): string => `--${join(o.prefix, "components", "mixins", kebab(mixin), kebab(name))}`;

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

/** "A keyframes name: `<prefix>-<name>` ... `df-spin`; with an empty prefix, the plain name" (A0010.6, Q504): the name kebab (Q753, `df-fade-in`). */
export const keyframesName = (name: string, o: NameOptions = {}): string => join(o.prefix, kebab(name));
