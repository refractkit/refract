// The SCSS mixin and styled-components export spellings of a component and its parts, and which of them a module of the output keeps (ADR 0010 decisions 3 and 4). Kept apart from `output-names.ts`
// (messages, schema) because `./query` ships it, under a size budget: it imports the member lists (data) and the spelling helpers only. (`./adapter` has no room for it.)
import { SCSS_MIXIN_NAMES } from "../grammar/reserved-names.js";
import { camel, kebab } from "../names/index.js";

/** The exports of the styled-components module a component's name can meet: the closed list's names that start with a capital letter (`SC_EXPORT_NAMES` in `grammar/reserved-names.ts`, pinned by a test), and `globalStyles`, the one fragment name. */
export const SC_EXPORT_MET: readonly string[] = "GlobalStyle globalStyles LAYERS Theme Vars".split(" ");

/** Sass reads `_` and `-` in an identifier alike. */
export const sass = (n: string): string => n.replace(/_/g, "-");
// Only mixins are reserved for a component or part: Sass keeps functions and mixins in separate namespaces (`@function alpha` and `@mixin alpha` compile together and both are callable through `@use`).
const up = (s: string): string => s[0]!.toUpperCase() + s.slice(1);

/**
 * The styled-components exports of a component's part, spelled as the module prints them (ADR 0010 decision 3, the mockup `Button`, `ButtonIcon`, `buttonStyles`): the component is `<Name>`
 * for the root part and `<Name><Part>` for the others (each camel-cased from its authored name, first letter upper-cased); the fragment object is `<name>Styles`, one per component.
 */
export const scExports = (component: string, part?: string): { component: string; fragment: string } => ({
  component: up(camel(component)) + (part !== undefined && part !== "root" ? up(camel(part)) : ""),
  fragment: `${camel(component)}Styles`,
});

/** What an output reserves for a component (`part` undefined) or for one of its parts: the spellings it would meet, as `[output, spelling]` pairs (none: the name is free). The fragment object `<name>Styles` belongs to the component. */
export function reservedComponentName(component: string, part?: string): (readonly ["scss" | "styled-components", string])[] {
  const out: (readonly ["scss" | "styled-components", string])[] = [];
  const mixin = kebab(component) + (part === undefined ? "" : `-${kebab(part)}`);
  if (SCSS_MIXIN_NAMES.includes(sass(mixin))) out.push(["scss", mixin]);
  const ex = scExports(component, part);
  for (const n of [ex.component, ...(part === undefined ? [ex.fragment] : [])]) if (SC_EXPORT_MET.includes(n)) out.push(["styled-components", n]);
  return out;
}
