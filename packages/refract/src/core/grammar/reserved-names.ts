import { camel, kebab } from "../names/index.js";
// The names the grammar reserves for a token or a child in a domain (ADR 0002 decision 4's table), as data (and two small spelling helpers from `names`), so an importer can read them
// from the adapter entry and the name node (names.ts) builds its rows from the same lists: one source.
/** A token or child name in a domain: a grammar key at that position. */
export const DOMAIN_TOKEN_NAMES = ["base", "default", "modes", "when", "at", "ladder", "scale", "live", "unit"] as const;
/** On colour tokens only. */
export const COLOUR_TOKEN_NAMES = ["palette", "step", "harmony"] as const;
/** In every domain: a value-form key would make its parent a value. */
export const VALUE_FORM_NAMES = ["ref", "modifiers", "join", "external", "var", "local", "literal"] as const;
/** A token name in a domain: the mixins key. */
export const MIXINS_NAMES = ["mixins"] as const;
/** A child of a scale seed: the generated children of a live scale. */
export const SCALE_SEED_CHILD_NAMES = ["ratio", "px"] as const;
/** A scaled length slot's key. */
export const FLUID_NAMES = ["fluid"] as const;
/** A child name of a colour token: the colour extra. */
export const COLOUR_CHILD_NAMES = ["on"] as const;
/** Every name a token written by an importer must not take, wherever it lands (the union of the rows above except the colour child). */
export const RESERVED_TOKEN_NAMES: readonly string[] = [...DOMAIN_TOKEN_NAMES, ...COLOUR_TOKEN_NAMES, ...VALUE_FORM_NAMES, ...MIXINS_NAMES, ...SCALE_SEED_CHILD_NAMES, ...FLUID_NAMES];
/** An axis name: the argument of the SCSS part mixins (`$unlayered`). */
export const AXIS_OUTPUT_NAMES = ["unlayered"] as const;
const words = (s: string): readonly string[] => s.split(" ");
/**
 * The SCSS module's member names, a closed list (ADR 0010 decision 4, `_tokens.scss`, `_maps.scss`, `_functions.scss`, `_media.scss`, `_conditions.scss`, `mixins/_typography.scss`): reserved in core for every
 * build, so adding an SCSS instance never breaks a theme that builds. A member added after 0.2's freeze is a new contract level (decision 10), never a new reservation. Variables are `$<name>`.
 */
// written as one word list, `key` + `frames` joined: the members include the names of the theme's own domains and kinds, which core code never branches on (the tests that guard that match the words)
export const SCSS_VARIABLE_NAMES = words("tokens tokens-static scopes-static breakpoints queries containers modes states key" + "frames typography");
/** The SCSS module's functions (`token()`, `value()`, `alpha()`, `mix()`, `keyframe()`). */
export const SCSS_FUNCTION_NAMES = ["token", "value", "alpha", "mix", "keyframe"] as const;
/** The SCSS module's mixins: the condition mixins and `typography()` (the part mixins, one per part, are the theme's own names beside these). */
export const SCSS_MIXIN_NAMES = words("media-up media-down media-between media-only container-up container-down establish mode state typography");
/** The styled-components module's own exports (ADR 0010 decision 3). A component's exports are `<Name>` (root) or `<Name><Part>`, and `<name>Styles`, compared in the export's own case. */
export const SC_EXPORT_NAMES = ["GlobalStyle", "globalStyles", "theme", "vars", "scope", "portalProps", "media", "container", "mode", "state", "alpha", "mix", "mixins", "LAYERS", "overridesClass", "instanceClass"] as const;
/** The why of each family (shared with the reserved-names rows in names.ts). */
export const SCSS_VARIABLE_WHY = "the SCSS module's own variable (`$tokens`, `$modes`, `$typography`, ...)";
export const SCSS_MEMBER_WHY = "the SCSS module's own mixin or function (`mode`, `state`, `media-up`, `token`, ...)";
export const SC_EXPORT_WHY = "an export of the styled-components module (`GlobalStyle`, `globalStyles`, `theme`, `vars`, ...)";

const upper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** Sass reads `_` and `-` in an identifier alike. */
const sass = (n: string): string => n.replace(/_/g, "-");
const SCSS_MEMBERS: ReadonlySet<string> = new Set([...SCSS_MIXIN_NAMES, ...SCSS_FUNCTION_NAMES]);
const SC_EXPORTS: ReadonlySet<string> = new Set(SC_EXPORT_NAMES);

/**
 * The styled-components exports of a component's part, spelled as the module prints them (ADR 0010 decision 3, the mockup `Button`, `ButtonIcon`, `buttonStyles`): the component is `<Name>`
 * for the root part and `<Name><Part>` for the others (each camel-cased from its authored name, first letter upper-cased); the fragment object is `<name>Styles`, one per component.
 */
export const scExports = (component: string, part?: string): { component: string; fragment: string } => ({
  component: upper(camel(component)) + (part === undefined || part === "root" ? "" : upper(camel(part))),
  fragment: `${camel(component)}Styles`,
});

/** What an output reserves for a component (`part` undefined) or for one of its parts: the spellings it would meet, as `[output, spelling]` pairs (none: the name is free). The fragment object `<name>Styles` belongs to the component. */
export function reservedComponentName(component: string, part?: string): (readonly ["scss" | "styled-components", string])[] {
  const out: (readonly ["scss" | "styled-components", string])[] = [];
  const mixin = part === undefined ? kebab(component) : `${kebab(component)}-${kebab(part)}`;
  if (SCSS_MEMBERS.has(sass(mixin))) out.push(["scss", mixin]);
  const ex = scExports(component, part);
  if (SC_EXPORTS.has(ex.component)) out.push(["styled-components", ex.component]);
  if (part === undefined && SC_EXPORTS.has(ex.fragment)) out.push(["styled-components", ex.fragment]);
  return out;
}
