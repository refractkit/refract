// `styled/index` re-exports several modules, and `export *` drops a name two of them have without a word. So a name the theme makes that another export already has is an error.
import type { Core, PrintContext } from "@refractkit/core/adapter";

type Module = "_layers" | "components" | "structures" | "scope" | "styles" | "tokens" | "helpers" | "index.js" | "components/*.js";
interface Export {
  module: Module;
  /** A type and a value of one name can stand together in one module. */
  type: boolean;
  what: string;
}

/** What the adapter itself exports. */
export const OWN: readonly [Module, "type" | "value", readonly string[]][] = [
  ["_layers", "value", ["LAYERS"]],
  ["components", "value", ["GlobalStyle"]],
  ["components", "type", ["PartComponent", "LibraryPart"]],
  ["structures", "type", ["StructureProps"]],
  ["scope", "value", ["Scope"]],
  ["scope", "type", ["ScopeProps", "AsComponent"]],
  ["styles", "value", ["mixins"]],
  ["styles", "type", ["StyleFragment", "StyleFragmentOptions"]],
  ["tokens", "value", ["vars", "theme", "providerTheme"]],
  ["tokens", "type", ["Vars", "Theme", "ProviderTheme"]],
  ["helpers", "value", ["media", "container", "mode", "state", "alpha", "mix"]],
  ["helpers", "type", ["BlockTag", "QueryTag", "ModeTag", "StateTag"]],
  ["index.js", "value", ["scope", "portalProps", "portalHost"]],
];

const upper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** `parts` are the qualified names of the theme's parts, `own` those that are components (two of them with one name are the components module's to report), `structures` the structure components with their place in the theme. */
export function reportNames(core: Core, ctx: PrintContext, parts: readonly string[], own: readonly string[], structures: readonly (readonly [name: string, path: string])[]): void {
  const exported = new Map<string, Export>();
  for (const [module, meaning, names] of OWN) for (const name of names) exported.set(name, { module, type: meaning === "type", what: `the adapter's own ${name}` });
  const said = new Set<string>();
  const add = (name: string, module: Module, type: boolean, path: string): void => {
    const other = exported.get(name);
    if (other === undefined) return void exported.set(name, { module, type, what: path });
    // within a module: a type beside a value is fine, and two parts with one name are reported where the components are made
    if (other.module === module && (other.type !== type || !other.what.startsWith("the adapter's"))) return;
    if (said.has(name)) return;
    said.add(name);
    // a structure's name is fixed (`Row`), so the component is the one to rename
    const [here, there] = module === "structures" && other.what.startsWith("components.") ? [other.what, path] : [path, other.what];
    ctx.report({ code: "name.clash", path: here, problem: `${here} and ${there} are both ${name} in styled/index`, fix: `rename ${here} (the name is taken only with the styled-components output)` });
  };
  const componentOf = (qualified: string): string => qualified.slice(0, qualified.indexOf("."));
  for (const qualified of own) {
    const component = componentOf(qualified);
    const part = qualified.slice(component.length + 1);
    const name = upper(core.camel(component)) + (part === "root" ? "" : upper(core.camel(part)));
    const path = `components.${component}${part === "root" ? "" : `.parts.${part}`}`;
    add(name, "components", false, path);
    add(`${name}Props`, "components", true, path);
  }
  for (const [name, path] of structures) {
    add(name, "structures", false, path);
    add(`${name}Props`, "structures", true, path);
  }
  for (const component of new Set(parts.map(componentOf))) {
    add(`${core.camel(component)}Styles`, "styles", false, `components.${component}`);
    add(`${core.camel(component)}Class`, "components/*.js", false, `components.${component}`);
  }
}
