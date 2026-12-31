// The manifest's `outputs.<instance>.contract` (ADR 0005 decision 2, ADR 0010 decision 10): the components an app imports, so a tool knows that `button.root` is `Button` and what it takes. The names, the elements and
// the props are the printed module's; a structure and `<Scope>` are no part of a component, and an instance part is none either: it is a value of its child's `instance`.
import type { Core, PrintContext, ThemeModel } from "@refractkit/core/adapter";
import { entriesOf, instancesOn } from "./components.js";
import { libraryOf } from "./library.js";

type Dict = Readonly<Record<string, unknown>>;
const dict = (v: unknown): Dict => (v !== null && typeof v === "object" ? (v as Dict) : {});

/** The parts that take an axis, as core's class helpers have it: `part` in the long form, `$part` in the short one, the root unless said. */
function carriers(axis: unknown): readonly string[] {
  const given = Array.isArray(axis) ? undefined : dict(axis)["values" in dict(axis) ? "part" : "$part"];
  return Array.isArray(given) ? given.map(String) : typeof given === "string" ? [given] : ["root"];
}

export interface ContractPart {
  export: string;
  /** A tag name, or a library's component as the theme names it. */
  element: string | Dict;
  /** Each prop with the values its type takes. */
  props: Record<string, (string | boolean)[]>;
  /** The value a prop has when it is left out; a prop not named here has none. */
  defaults?: Record<string, string | boolean>;
  /** The props that also take a value per breakpoint (`size={{ base: "sm", md: "lg" }}`), with the breakpoints. */
  responsive?: Record<string, string[]>;
  /** A prop or a value of `instance` the theme spells another way (`edgeTone` is the axis `edge-tone`), with the theme's spelling: the key under `components`. */
  names?: Record<string, string>;
}

export function contractOf(model: ThemeModel, core: Core, ctx: PrintContext): { import: string; global: string; parts: Record<string, ContractPart>; types: string } {
  const components = dict(ctx.raw?.["components"]);
  // the package's own subpath, its instance's folder in front, as `outputs` lists it: the hook is not told the alias or the name an app imports the package by
  const from = `./${ctx.subpath === undefined || ctx.subpath === "" ? "" : `${ctx.subpath}/`}styled`;
  const parts = entriesOf(model, core, ctx).map(({ component, part, name, element }): [string, ContractPart] => {
    const written = Object.entries(model.context.axes[`components.${component}`] ?? {});
    const axes = written
      // a breakpoint's attribute of a responsive axis is no prop of its own
      .filter(([a, x]) => x.responsive === undefined && carriers(dict(dict(components[component])["axes"])[a]).includes(part))
      .sort(([, a], [, b]) => a.order - b.order);
    const props: ContractPart["props"] = Object.fromEntries(axes.map(([a, x]) => [core.camel(a), x.values.every((v) => typeof v === "boolean") ? [false, true] : x.values.map(String)]));
    const instances = part === "root" ? instancesOn(model, core, ctx.prefix, component) : [];
    if (instances.length > 0) props["instance"] = instances.map(([n]) => n);
    const some = <T>(entries: [string, T][]): Record<string, T> | undefined => (entries.length === 0 ? undefined : Object.fromEntries(entries));
    const defaults = some(axes.flatMap(([a, x]): [string, string | boolean][] => (x.default === undefined ? [] : [[core.camel(a), typeof x.default === "boolean" ? x.default : String(x.default)]])));
    const responsive = some(axes.flatMap(([a]): [string, string[]][] => { const at = written.flatMap(([, x]) => (x.responsive?.axis === a ? [x.responsive.breakpoint] : [])); return at.length === 0 ? [] : [[core.camel(a), at]]; }));
    const names = some([...axes.map(([a]): [string, string] => [core.camel(a), a]), ...instances.map(([n, , q]): [string, string] => [n, q])].filter(([n, a]) => n !== a));
    const library = libraryOf(element);
    return [`${component}.${part}`, { export: name, element: typeof element === "string" ? element : typeof library === "object" ? dict(element) : "div", props, ...(defaults && { defaults }), ...(responsive && { responsive }), ...(names && { names }) }];
  });
  return { import: from, global: "GlobalStyle", parts: Object.fromEntries(parts), types: `${from}/index.${ctx.options["js"] === false ? "ts" : "d.ts"}` };
}
