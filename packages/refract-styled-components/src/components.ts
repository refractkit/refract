// `styled/components`: `GlobalStyle` and one styled component for each part (ADR 0010 decision 3). The rules are the shared printer's pieces, in the same layers and order as theme.css, each selector written on `&`; the axis attributes
// are the class helper's (`components/<name>.js`), so the element carries the markup the CSS output has. Styles are static: no interpolation, so a class never depends on a prop.
import type { Core, PrintContext, ThemeModel } from "@refractkit/core/adapter";
import { declarationLine, emitFor, layerNames, piecesOfPart, selectorOnRule } from "@refractkit/css-print";
import type { Emit, RulePiece } from "@refractkit/css-print";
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

/** The parts that are components, in the theme's order. An instance part is a class on another component's root (ADR 0005 decision 4), so it is none. */
function partsOf(model: ThemeModel, core: Core, ctx: PrintContext, deepest: number, pieces: readonly RulePiece[]): Part[] {
  const components = dict(ctx.raw?.["components"]);
  const exported = new Map<string, string>();
  return partNames(model, core, ctx).filter((p) => model.context.instances?.[p] === undefined).map((qualified) => {
    const component = qualified.slice(0, qualified.indexOf("."));
    const part = qualified.slice(component.length + 1);
    // the hint is the theme's own entry: on the part, or on the component written as its root part
    const own = dict(components[component]);
    const parts = own["parts"];
    const element = dict(parts === undefined ? own : dict(parts)[part])["element"];
    const name = upper(core.camel(component)) + (part === "root" ? "" : upper(core.camel(part)));
    const path = `components.${component}${parts === undefined ? "" : `.parts.${part}`}`;
    const other = exported.get(name);
    if (other !== undefined) ctx.report({ code: "name.clash", path, problem: `${path} and ${other} are both the component ${name} in styled/components`, fix: "rename one of them" });
    exported.set(name, path);
    if (element !== undefined && typeof element !== "string")
      ctx.report({ code: "styled-components.library-element", path: `${path}.element`, problem: `the styled-components adapter doesn't wrap a library's component yet, so ${name} renders a div`, fix: "pass the library's component with `as`, or use its class helper" });
    return {
      component,
      part,
      name,
      tag: typeof element === "string" ? element : "div",
      css: blockOf(piecesOfPart(pieces, component, part), model, ctx.prefix, deepest, emitFor(ctx.minify === true)),
    };
  });
}

// `part` is a call, so a bundler drops an unused component by its `PURE` mark: a tagged template can't carry one, and its helper is a function, because reading `buttonClass.root` in the call would keep it. The styles are passed as styled-components takes a template's: a list with one string.
// `displayName` is set afterwards, because `withConfig` would put it in the class.
const PART_NOTE = `// A part as a component: its anchor class is the \`componentId\`, its axes become the attributes the class helper gives, and neither reaches the element as a prop.\n`;
const partJs = `const part = (name, tag, helperOf, css) => {
  const helper = helperOf();
  alone(helper.anchor);
  const axes = Object.keys(helper[Symbol.for("refract.axes")]);
  const Part = styled(tag)
    .withConfig({ componentId: helper.anchor, shouldForwardProp: (prop) => !axes.includes(prop) })
    .attrs((props) => {
      const { className, ...attributes } = helper(Object.fromEntries(axes.map((axis) => [axis, props[axis]])));
      return attributes;
    })([\`\${LAYERS}\\n\${css}\`]);
  Part.displayName = name;
  return Part;
};
`;
// `GlobalStyle` is a call for the same reason a part is, and its CSS is one string: nothing in it is read when the module loads, so an unused one is dropped.
const GLOBAL_NOTE = `// The theme's global styles: the tokens and their modes, keyframes, reset, globals, structures, utilities and instance parts. Render it once, at the root.\n`;
const FACES = " The font faces are not in it: import `styled/fonts.css` too.";
const globalJs = `const globalStyle = (css) => {
  const Global = (ns.createGlobalStyle ?? ns.default.createGlobalStyle)([css]);
  Global.displayName = "GlobalStyle";
  return Global;
};
`;
const globalTs = `type Global = (css: string[]) => (() => ReactElement | null) & { displayName?: string };
const globalStyle = (css: string): (() => ReactElement | null) => {
  const make = (ns as unknown as { createGlobalStyle?: Global }).createGlobalStyle ?? (ns.default as unknown as { createGlobalStyle: Global }).createGlobalStyle;
  const Global = make([css]);
  Global.displayName = "GlobalStyle";
  return Global;
};
`;
const globalDoc = (faces: boolean): string => `/** The theme's global styles, a component with no props: render it once, at the root.${faces ? FACES : ""} */\n`;
const TYPES = `/** The props of a part's element, with the part's own axes. */
export type PartComponent<Tag extends string, Axes extends object> = IStyledComponent<"web", Omit<Tag extends ElementType ? ComponentPropsWithRef<Tag> : ComponentPropsWithRef<"div">, keyof Axes> & Axes>;
`;
const partTs = `type Styled = (tag: string) => { withConfig(options: object): { attrs(more: (props: Record<string, unknown>) => object): (css: string[]) => { displayName?: string } } };
type Helper<Axes extends object> = { (props?: Axes | null): { className: string }; readonly anchor: string };
const part = <Tag extends string, Axes extends object>(name: string, tag: Tag, helperOf: () => Helper<Axes>, css: string): PartComponent<Tag, Omit<Axes, "className">> => {
  const helper = helperOf();
  alone(helper.anchor);
  const axes = Object.keys((helper as unknown as Record<symbol, object>)[Symbol.for("refract.axes")]!);
  const Part = styled(tag)
    .withConfig({ componentId: helper.anchor, shouldForwardProp: (prop: string) => !axes.includes(prop) })
    .attrs((props) => {
      const { className: _, ...attributes } = helper(Object.fromEntries(axes.map((axis) => [axis, props[axis]])) as Axes);
      return attributes;
    })([\`\${LAYERS}\\n\${css}\`]);
  Part.displayName = name;
  return Part as unknown as PartComponent<Tag, Omit<Axes, "className">>;
};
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

/** The module's text, and its declarations. `pieces` are the theme's rules and `global` is `GlobalStyle`'s CSS. */
export function componentsModule(model: ThemeModel, core: Core, ctx: PrintContext, deepest: number, ts: boolean, pieces: readonly RulePiece[], global: string): { module: string; dts: string } {
  const note = (text: string): string => (ctx.minify === true ? "" : text);
  const parts = partsOf(model, core, ctx, deepest, pieces);
  // from this instance's `styled/` to the package's own folder
  const up = "../".repeat(1 + (ctx.subpath ?? "").split("/").filter((s) => s !== "").length);
  const helper = (component: string): string => `${core.camel(component)}Class`;
  const helpers = [...new Set(parts.map((p) => p.component))].map((c) => `import ${helper(c)} from "${up}components/${core.kebab(c)}.js";\n`).join("");
  const of = (p: Part): string => `${helper(p.component)}.${core.camel(p.part)}`;
  const head = `${note("// The global styles and the components, one for each part. A module of its own, because it alone carries the directive.\n")}`;
  const types = 'import type { ComponentPropsWithRef, ElementType } from "react";\nimport type { IStyledComponent } from "styled-components";\n';
  const globalTypes = 'import type { ReactElement } from "react";\n';
  const props = (p: Part): string => `Omit<NonNullable<Parameters<typeof ${of(p)}>[0]>, "className">`;
  const propsType = (p: Part): string => `export type ${p.name}Props = ${props(p)};\n`;
  const some = parts.length > 0;
  const module = [
    `"use client";\n${head}import * as sc from "styled-components";\n`,
    ts ? globalTypes : "",
    ts && some ? types : "",
    helpers,
    some ? 'import { LAYERS } from "./_layers.js";\n' : "",
    `\n${versionCheck(ts, note)}`,
    // before the components: styled-components orders its style rules by definition, and a part wins a tie with a structure or a container's anchor by coming later
    `\n${note(model.context.fontFaces.length > 0 ? GLOBAL_NOTE.replace(/\n$/, `${FACES}\n`) : GLOBAL_NOTE)}${ts ? globalTs : globalJs}\nexport const GlobalStyle = /*#__PURE__*/ globalStyle(\`${literal(global)}\`);\n`,
    some ? `\n${note(ALONE_NOTE)}${alone(`${ctx.subpath === undefined || ctx.subpath === "" ? "" : `${ctx.subpath}/`}styled`, ts)}\nconst styled = ${ts ? "(ns.default.default ?? ns.default) as Styled" : "ns.default.default ?? ns.default"};\n${ts ? TYPES + partTs.replace("const part =", () => `${note(PART_NOTE)}const part =`) : note(PART_NOTE) + partJs}` : "",
    ...parts.map((p) => `\n${ts ? propsType(p) : ""}export const ${p.name} = /*#__PURE__*/ part("${p.name}", "${p.tag}", () => ${of(p)}, \`${literal(p.css)}\`);\n`),
  ].join("");
  const dts = [
    globalTypes,
    some ? `${types}${helpers}` : "",
    `\n${note(globalDoc(model.context.fontFaces.length > 0))}export declare const GlobalStyle: () => ReactElement | null;\n`,
    some ? `\n${note("/** The props of a part's element, with the part's own axes. */\n")}${TYPES.slice(TYPES.indexOf("\n") + 1)}` : "",
    ...parts.map((p) => `\n${propsType(p)}export declare const ${p.name}: PartComponent<"${p.tag}", ${p.name}Props>;\n`),
  ].join("");
  return { module, dts };
}
