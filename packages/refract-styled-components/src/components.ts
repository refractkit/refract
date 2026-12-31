// `GlobalStyle` and one styled component for each part (ADR 0010 decision 3): `styled/_part` has what every component needs, `styled/components/<component>` the parts of one, and `styled/components` re-exports them
// all. Each is a client module of its own, because a bundler that keeps a client module whole must not take the other components and their libraries with it. The rules are the shared printer's pieces, in the same layers and order as theme.css, each selector written on `&`; the axis attributes
// are the class helper's (`components/<name>.js`), so the element carries the markup the CSS output has. Styles are static: no interpolation, so a class never depends on a prop.
import type { Core, PrintContext, ThemeModel } from "@refractkit/core/adapter";
import { declarationLine, emitFor, layerNames, piecesOfPart, selectorOnRule } from "@refractkit/css-print";
import type { Emit, RulePiece } from "@refractkit/css-print";
import { libraryOf } from "./library.js";
import type { Library } from "./library.js";
import { safeSelector } from "./stylis.js";
import { PROCESS, versionCheck } from "./version.js";

const upper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
type Dict = Readonly<Record<string, unknown>>;
const dict = (v: unknown): Dict => (v !== null && typeof v === "object" ? (v as Dict) : {});

/** CSS as the text of a template literal. */
const literal = (css: string): string => css.replace(/[\\`]|\$\{/g, "\\$&");

interface Part {
  component: string;
  part: string;
  /** The export: `Button`, `ButtonIcon`. */
  name: string;
  tag: string;
  /** The library component it wraps, in place of the tag. */
  library?: Library;
  css: string;
}

/** A part's rules as a block of its component: the `@layer`s in the statement's order, each rule on `&`. */
function blockOf(mine: ReturnType<typeof piecesOfPart>, model: ThemeModel, prefix: string, deepest: number, out: Emit): string {
  return layerNames(deepest)
    .flatMap((layer) => {
      // neighbours under the same at-rules share them
      const runs: { wrappers: readonly string[]; rules: { on: string[]; lines: string[] }[] }[] = [];
      for (const { piece, part } of mine.filter((m) => m.piece.layer === layer)) {
        const on = selectorOnRule(piece, part, [], model.context, prefix);
        if (on === undefined) throw new Error(`styled-components: the rule ${piece.source} has no selector under ${piece.wrappers.join(" ")}`);
        const last = runs[runs.length - 1];
        // the first `&` is the rule around; any other is the theme's own text
        const rule = { on: on.map((s) => `&${safeSelector(s.slice(1))}`), lines: piece.declarations.map((d) => declarationLine(d)) };
        if (last !== undefined && last.wrappers.join("\0") === piece.wrappers.join("\0")) last.rules.push(rule);
        else runs.push({ wrappers: piece.wrappers, rules: [rule] });
      }
      const nest = (wrappers: readonly string[], rules: { on: string[]; lines: string[] }[], depth: number): string[] =>
        wrappers.length === 0 ? rules.map((r) => out.rule(r.on, r.lines, depth)) : [out.at(wrappers[0]!, nest(wrappers.slice(1), rules, depth + 1), depth)];
      const blocks = runs.flatMap((r) => nest(r.wrappers, r.rules, 1));
      return blocks.length === 0 ? [] : [out.at(`@layer ${layer}`, blocks, 0)];
    })
    .join(out.min ? "" : "\n");
}

/** The theme's parts, one with no rule too (the class helpers have it, and another part may look at it), then any only the model has. */
export function partNames(model: ThemeModel, core: Core, ctx: PrintContext): string[] {
  const components = dict(ctx.raw?.["components"]);
  const written = Object.entries(components).flatMap(([c, v]) => (c === "mixins" ? [] : dict(v)["parts"] === undefined ? [`${c}.root`] : Object.keys(dict(dict(v)["parts"])).map((p) => `${c}.${p}`)));
  return [...new Set([...written, ...core.parts(model)])];
}

export interface Entry {
  component: string;
  part: string;
  /** The export: `Button`, `ButtonIcon`. */
  name: string;
  /** Where the theme writes it (`components.button.parts.icon`). */
  path: string;
  /** The theme's `element`: a tag name, or a library's component. */
  element: unknown;
}

/** The parts that are components, in the theme's order. An instance part is a class on another component's root (ADR 0005 decision 4), so it is none. */
export function entriesOf(model: ThemeModel, core: Core, ctx: PrintContext): Entry[] {
  const components = dict(ctx.raw?.["components"]);
  return partNames(model, core, ctx).filter((p) => model.context.instances?.[p] === undefined).map((qualified) => {
    const component = qualified.slice(0, qualified.indexOf("."));
    const part = qualified.slice(component.length + 1);
    // the hint is the theme's own entry: on the part, or on the component written as its root part
    const own = dict(components[component]);
    const parts = own["parts"];
    const element = dict(parts === undefined ? own : dict(parts)[part])["element"];
    const name = upper(core.camel(component)) + (part === "root" ? "" : upper(core.camel(part)));
    return { component, part, name, path: `components.${component}${parts === undefined ? "" : `.parts.${part}`}`, element };
  });
}

/** The instance parts that sit on a component's root, by the name the `instance` prop takes, with their class. */
export function instancesOn(model: ThemeModel, core: Core, prefix: string, component: string): [name: string, cls: string, path: string][] {
  return Object.entries(model.context.instances ?? {}).filter(([, child]) => child === component).map(([q]) => {
    const at = q.indexOf(".");
    return [`${core.camel(q.slice(0, at))}.${core.camel(q.slice(at + 1))}`, core.className(q.slice(0, at), { prefix, part: q.slice(at + 1) }), q];
  });
}

function partsOf(model: ThemeModel, core: Core, ctx: PrintContext, deepest: number, pieces: readonly RulePiece[]): Part[] {
  const exported = new Map<string, string>();
  return entriesOf(model, core, ctx).map(({ component, part, name, path, element }) => {
    const other = exported.get(name);
    if (other !== undefined) ctx.report({ code: "name.clash", path, problem: `${path} and ${other} are both the component ${name} in styled/components`, fix: "rename one of them" });
    exported.set(name, path);
    const library = libraryOf(element);
    if (typeof library === "string") ctx.report({ code: "styled-components.library-element", path: `${path}.element`, problem: `${library}, so ${name} renders a div`, fix: "name the package that has the component, or pass the component with `as`" });
    return {
      component,
      part,
      name,
      ...(typeof library === "object" && { library }),
      tag: typeof element === "string" ? element : "div",
      css: blockOf(piecesOfPart(pieces, component, part), model, ctx.prefix, deepest, emitFor(ctx.minify === true)),
    };
  });
}

// `part` is a call, so a bundler drops an unused component by its `PURE` mark: a tagged template can't carry one, and its helper is a function, because reading `buttonClass.root` in the call would keep it. The styles are passed as styled-components takes a template's: a list with one string.
// `displayName` is set afterwards, because `withConfig` would put it in the class.
const PART_NOTE = `// A part as a component: its anchor class is the \`componentId\`, its axes become the attributes the class helper gives, and neither reaches the element as a prop.\n`;
// A library's component comes behind a function, as the helper does: a bundler keeps a `Dialog.Title` read in the call, and the library with it, though the part is unused.
// In `attrs`, the part's own class is the componentId: only what overrides and an instance part add after it is passed on.
const partOf = (ts: boolean): string => {
  const t = (type: string): string => (ts ? type : "");
  return `export const part = ${t("<Part>")}(name${t(": string")}, given${t(": unknown")}, helperOf${t(": () => Helper")}, css${t(": string")}, instances${t(": Readonly<Record<string, string>>")} = {})${t(": Part")} => {
  const tag = typeof given === "function" ? given() : given;
  if (!tag || typeof tag === "number") throw new Error(\`refract: \${name}: its library gives \${String(tag)} for it: check import and export of the part's element in the theme\`);
  const helper = helperOf();
  alone(helper.anchor);
  const axes = Object.keys(${ts ? '(helper as unknown as Record<symbol, object>)[Symbol.for("refract.axes")]!' : 'helper[Symbol.for("refract.axes")]'});
  const own = [...axes, "overrides", "instance"];
  const said = new Set${t("<string>")}();
  const instanceClass = (instance${t(": unknown")})${t(": string | undefined")} => {
    if (instance == null || Object.prototype.hasOwnProperty.call(instances, String(instance))) return instances[String(instance)];
    try { if (process.env.NODE_ENV !== "production" && !said.has(String(instance)) && said.add(String(instance))) console.warn(\`refract: \${name}: unknown instance "\${instance}" (known: \${Object.keys(instances).join(", ") || "none"})\`); } catch {}
    return undefined;
  };
  const Part = styled(tag)
    .withConfig({ componentId: helper.anchor, shouldForwardProp: (prop${t(": string")}) => !own.includes(prop) })
    .attrs((props) => {
      const { className, ...attributes } = helper(Object.fromEntries(axes.map((axis) => [axis, props[axis]]))${t(" as never")}, { ...${ts ? "(props.overrides as object | undefined)" : "props.overrides"}, instance: instanceClass(props.instance) }${t(" as never")});
      const more = className.slice(helper.className.length + 1);
      return more === "" ? attributes : { ...attributes, className: more };
    })([\`\${LAYERS}\\n\${css}\`]);
  Part.displayName = name;
  return Part${t(" as unknown as Part")};
};
`;
};
const PART_MODULE_NOTE = "// What every component's module needs: the version check, `GlobalStyle` and `part`. `GlobalStyle` is defined here, so before any component.\n";
const BARREL_NOTE = "// `GlobalStyle` and the components, one for each part. No directive: each component is a client module of its own, so a page takes only what it uses.\n";
// `GlobalStyle` is a call for the same reason a part is, and its CSS is one string: nothing in it is read when the module loads, so an unused one is dropped.
const GLOBAL_NOTE = `// The theme's global styles: the tokens and their modes, keyframes, reset, globals, structures, utilities and instance parts. Render it once, at the root.\n`;
const FACES = " The font faces are not in it: import `styled/fonts.css` too.";
const globalJs = `export const globalStyle = (css, name = "GlobalStyle") => {
  const Global = (ns.createGlobalStyle ?? ns.default.createGlobalStyle)([css]);
  Global.displayName = name;
  return Global;
};
`;
const globalTs = `type MakeGlobal = (css: string[]) => (() => ReactElement | null) & { displayName?: string };
export const globalStyle = (css: string, name = "GlobalStyle"): (() => ReactElement | null) => {
  const make = (ns as unknown as { createGlobalStyle?: MakeGlobal }).createGlobalStyle ?? (ns.default as unknown as { createGlobalStyle: MakeGlobal }).createGlobalStyle;
  const Global = make([css]);
  Global.displayName = name;
  return Global;
};
`;
const globalDoc = (faces: boolean): string => `/** The theme's global styles, a component with no props: render it once, at the root.${faces ? FACES : ""} */\n`;
const TYPES = `/** The props of a part's element, with the part's own: its axes, \`overrides\` and, on a component's root, \`instance\`. */
export type PartComponent<Tag, Props extends object> = IStyledComponent<"web", Omit<Tag extends ElementType ? ComponentPropsWithRef<Tag> : ComponentPropsWithRef<"div">, keyof Props> & Props>;
/** What a part helper takes as axes. */
export type Axes<Helper extends (...given: never[]) => unknown> = Omit<NonNullable<Parameters<Helper>[0]>, "className">;
/** The CSS properties of the utility families the theme lists, as the part helper takes them. */
export type Overrides<Helper extends (...given: never[]) => unknown> = Omit<NonNullable<Parameters<Helper>[1]>, "instance"> extends infer Given ? ([keyof Given] extends [never] ? Record<string, never> : Given) : never;
`;
const PART_TYPES = `type Styled = (tag: unknown) => { withConfig(options: object): { attrs(more: (props: Record<string, unknown>) => object): (css: string[]) => { displayName?: string } } };
type Helper = { (props?: never, overrides?: never): { className: string }; readonly anchor: string; readonly className: string };
`;

const LIBRARY_TYPES = `type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Global = HTMLAttributes<HTMLElement>;
/** The named props, of each member of a union; an index signature and \`any\` name none. */
type Known<Given> = Given extends unknown ? keyof { [K in keyof Given as string extends K ? never : number extends K ? never : symbol extends K ? never : K]: 1 } : never;
type At<Given, K> = Given extends unknown ? (K extends keyof Given ? Given[K] : never) : never;
/** The axes that are also props of the library's component, but for an attribute every element has (color, title). */
type Shared<Own, Given> = { [K in keyof Own & Known<Given>]-?: K extends keyof Global ? (Same<At<Given, K>, Global[K]> extends true ? never : K) : K }[keyof Own & Known<Given>];
/** A library's component as a part. An axis named like one of its props would keep that prop from it: the type is then a text that says so, and using the component is an error. */
export type LibraryPart<Component extends ElementType, Own extends object, Props extends object, Name extends string> = [Shared<Own, ComponentPropsWithRef<Component>>] extends [never] ? PartComponent<Component, Props> : \`the axis \${Shared<Own, ComponentPropsWithRef<Component>> & string} is also a prop of \${Name}: rename the axis in the theme\`;
`;

// Two styled outputs of one theme print the same `componentId`s, and styled-components then mixes up their classes. On a server both may be loaded for different pages, so only a page says it.
const ALONE_NOTE = "// Two styled outputs of one theme give their components the same class, so a page can hold only one: in development it says so.\n";
const alone = (instance: string, ts: boolean): string => `${ts ? PROCESS : ""}const alone = (anchor${ts ? ": string" : ""})${ts ? ": void" : ""} => {
  let dev = false;
  try { dev = process.env.NODE_ENV !== "production" && typeof document !== "undefined"; } catch {}
  if (!dev) return;
  const all = globalThis${ts ? " as unknown as Record<symbol, Map<string, string> | undefined>" : ""};
  const seen = (all[Symbol.for("refract.styled")] ??= new Map());
  const other = seen.get(anchor);
  if (other === undefined) seen.set(anchor, ${JSON.stringify(instance)});
  else if (other !== ${JSON.stringify(instance)} && !seen.has("")) {
    seen.set("", "");
    console.warn(\`refract: this page loads two styled outputs with the class \${anchor}, \${other} and ${instance}: import the components from one of them\`);
  }
};
`;

export interface Module {
  /** Under `styled/`, without the extension. */
  name: string;
  module: string;
  dts: string;
}

const SHARED: Readonly<Record<string, [declared: string, given: string]>> = {
  PartComponent: ["<Tag, Props extends object>", "<Tag, Props>"],
  LibraryPart: ['<Component extends import("react").ElementType, Own extends object, Props extends object, Name extends string>', "<Component, Own, Props, Name>"],
};

/**
 * A part may be called like another component's props type (`button-props` beside `button`) or like a shared type: one name with a value and a type, which the barrel's two exports can't join, so it declares both.
 */
function joined(parts: readonly Part[], core: Core, ts: boolean): string {
  return parts
    .flatMap((p) => {
      const owner = parts.find((o) => `${o.name}Props` === p.name && o.component !== p.component);
      const [declared, given] = owner === undefined ? (SHARED[p.name] ?? []) : ["", ""];
      if (declared === undefined) return [];
      const from = owner === undefined ? "./_part.js" : `./components/${core.kebab(owner.component)}.js`;
      const value = `value${p.name}`;
      const type = `type${p.name}`;
      return [
        `import { ${p.name} as ${value} } from "./components/${core.kebab(p.component)}.js";\nimport type { ${p.name} as ${type} } from "${from}";\n${ts ? `export const ${p.name} = ${value};` : `export declare const ${p.name}: typeof ${value};`}\nexport type ${p.name}${declared} = ${type}${given};\n`,
      ];
    })
    .join("");
}

/** `_part`, `components` and a module for each component. `pieces` are the theme's rules and `global` is `GlobalStyle`'s CSS; `structures` are the barrel's names from `styled/structures`. */
export function componentModules(model: ThemeModel, core: Core, ctx: PrintContext, deepest: number, ts: boolean, pieces: readonly RulePiece[], global: string, structures?: { values: readonly string[]; types: readonly string[] }): Module[] {
  const note = (text: string): string => (ctx.minify === true ? "" : text);
  const parts = partsOf(model, core, ctx, deepest, pieces);
  // from this instance's `styled/components/` to the package's own folder
  const up = "../".repeat(2 + (ctx.subpath ?? "").split("/").filter((s) => s !== "").length);
  const helper = (component: string): string => `${core.camel(component)}Class`;
  const of = (p: Part): string => `${helper(p.component)}.${core.camel(p.part)}`;
  const globalTypes = 'import type { ReactElement } from "react";\n';
  const globalDecl = `\n${note(globalDoc(model.context.fontFaces.length > 0))}export declare const GlobalStyle: () => ReactElement | null;\n`;
  // the instance parts that sit on each component, by the name the prop takes
  const instances = (p: Part): [name: string, cls: string, path: string][] => (p.part !== "root" ? [] : instancesOn(model, core, ctx.prefix, p.component));
  // the library's components, each under a name no part's export has
  const base = (p: Part): string => `_${p.name}`;
  // the shared types come as `types.`: an export is capitalised, so none of them can clash with it
  const typeOf = (p: Part): string =>
    p.library === undefined ? `types.PartComponent<"${p.tag}", ${p.name}Props>` : `types.LibraryPart<typeof ${base(p)}${p.library.members}, types.Axes<typeof ${of(p)}>, ${p.name}Props, ${JSON.stringify(p.library.shown)}>`;
  const made = (p: Part): string => {
    const on = instances(p);
    return `/*#__PURE__*/ part${ts ? `<${typeOf(p)}>` : ""}("${p.name}", ${p.library === undefined ? `"${p.tag}"` : `() => ${base(p)}${p.library.members}`}, () => ${of(p)}, \`${literal(p.css)}\`${on.length === 0 ? "" : `, ${JSON.stringify(Object.fromEntries(on))}`})`;
  };
  const props = (p: Part): string => {
    const names = instances(p).map(([n]) => JSON.stringify(n)).join(" | ");
    return `types.Axes<typeof ${of(p)}> & { /** CSS properties of the families the theme's utilities list, by token name; none listed, none taken. */ overrides?: types.Overrides<typeof ${of(p)}> | undefined${p.part === "root" ? `; /** The parent's part that sits on this component. */ instance?: ${names === "" ? "never" : names} | undefined` : ""} }`;
  };
  const propsType = (p: Part): string => `export type ${p.name}Props = ${props(p)};\n`;

  const some = parts.length > 0;
  const libraryParts = parts.some((p) => p.library !== undefined);
  const allTypes = libraryParts ? TYPES + LIBRARY_TYPES : TYPES;
  const partTypes = ctx.minify === true ? allTypes.replace(/^\/\*\*.*\n/gm, "") : allTypes;
  const reactTypes = `import type { ComponentPropsWithRef, ElementType${libraryParts ? ", HTMLAttributes" : ""} } from "react";\nimport type { IStyledComponent } from "styled-components";\n`;
  const shared: Module = {
    name: "_part",
    module: [
      `"use client";\n${note(PART_MODULE_NOTE)}import * as sc from "styled-components";\n`,
      ts ? globalTypes : "",
      ts && some ? reactTypes : "",
      some ? 'import { LAYERS } from "./_layers.js";\n' : "",
      `\n${versionCheck(ts, note)}`,
      // before `part`: styled-components orders its style rules by definition, and a part wins a tie with a structure or a container's anchor by coming later
      `\n${note(model.context.fontFaces.length > 0 ? GLOBAL_NOTE.replace(/\n$/, `${FACES}\n`) : GLOBAL_NOTE)}${ts ? globalTs : globalJs}\nexport const GlobalStyle = /*#__PURE__*/ globalStyle(\`${literal(global)}\`);\n`,
      some ? `\n${note(ALONE_NOTE)}${alone(`${ctx.subpath === undefined || ctx.subpath === "" ? "" : `${ctx.subpath}/`}styled`, ts)}\nconst styled = ${ts ? "(ns.default.default ?? ns.default) as Styled" : "ns.default.default ?? ns.default"};\n${ts ? partTypes + PART_TYPES : ""}${note(PART_NOTE)}${partOf(ts)}` : "",
    ].join(""),
    dts: [globalTypes, some ? reactTypes : "", globalDecl, some ? `\n${partTypes}` : ""].join(""),
  };

  // a module for each component, in the theme's order
  const components = [...new Set(parts.map((p) => p.component))];
  const modules = components.map((component): Module => {
    const mine = parts.filter((p) => p.component === component);
    const libraries = mine.flatMap((p) => (p.library === undefined ? [] : [`import { ${p.library.export} as ${base(p)} } from ${JSON.stringify(p.library.from)};\n`])).join("");
    const imports = `${libraries}import ${helper(component)} from "${up}components/${core.kebab(component)}.js";\n`;
    const types = 'import type * as types from "../_part.js";\n';
    return {
      name: `components/${core.kebab(component)}`,
      module: `"use client";\n${ts ? types : ""}${imports}import { part } from "../_part.js";\n${mine.map((p) => `\n${ts ? propsType(p) : ""}export const ${p.name} = ${made(p)};\n`).join("")}`,
      dts: `${types}${imports}${mine.map((p) => `\n${propsType(p)}export declare const ${p.name}: ${typeOf(p)};\n`).join("")}`,
    };
  });

  // the shared types, but for one a part is called like
  const shown = (libraryParts ? Object.keys(SHARED) : ["PartComponent"]).filter((n) => !parts.some((p) => p.name === n)).join(", ");
  const globalExport = 'export { GlobalStyle } from "./_part.js";\n';
  // declarations aren't bundled, so there a star says all a module has
  const typed = `${globalExport}${some && shown !== "" ? `export type { ${shown} } from "./_part.js";\n` : ""}${modules.map((m) => `export * from "./${m.name}.js";\n`).join("")}${structures === undefined ? "" : 'export * from "./structures.js";\n'}${joined(parts, core, false)}`;
  // The values are named: Next's Turbopack follows `export { X } from` to the one module a page uses, and takes every client module behind an `export *` on a server page
  const two = joined(parts, core, true);
  // JavaScript has no type to join a value with, so it names every part; and a part called `props` (`DialogProps`) brings its type of that name with the value
  const named = (type: boolean, joins = two): string =>
    components
      .map((component) => {
        const values = parts.filter((p) => p.component === component).map((p) => p.name);
        const names = (type ? values.map((n) => `${n}Props`).filter((n) => !values.includes(n)) : values).filter((n) => !joins.includes(`const ${n} =`));
        return names.length === 0 ? "" : `export ${type ? "type " : ""}{ ${names.join(", ")} } from "./components/${core.kebab(component)}.js";\n`;
      })
      .join("");
  const laid = structures === undefined ? "" : `export { ${structures.values.join(", ")} } from "./structures.js";\n`;
  const laidTypes = structures === undefined ? "" : `export type { ${structures.types.join(", ")} } from "./structures.js";\n`;
  const source = `${globalExport}${some && shown !== "" ? `export type { ${shown} } from "./_part.js";\n` : ""}${named(false)}${named(true)}${laid}${laidTypes}${two}`;
  const barrel: Module = { name: "components", module: `${note(BARREL_NOTE)}${ts ? source : `${globalExport}${named(false, "")}${laid}`}`, dts: typed };
  return [shared, barrel, ...modules];
}
