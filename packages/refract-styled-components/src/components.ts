// `styled/components`: one styled component for each part (ADR 0010 decision 3). The rules are the shared printer's pieces, in the same layers and order as theme.css, each selector written on `&`; the axis attributes
// are the class helper's (`components/<name>.js`), so the element carries the markup the CSS output has. Styles are static: no interpolation, so a class never depends on a prop.
import type { Core, PrintContext, Rule, ThemeModel } from "@refractkit/core/adapter";
import { declarationLine, emitFor, layerNames, piecesOfPart, rulePieces, selectorOnRule } from "@refractkit/css-print";
import type { Emit } from "@refractkit/css-print";
import { versionCheck } from "./version.js";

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
        const rule = { on, lines: piece.declarations.map((d) => declarationLine(d)) };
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
function namesOf(components: Dict, model: ThemeModel, core: Core): string[] {
  const written = Object.entries(components).flatMap(([c, v]) => (c === "mixins" ? [] : dict(v)["parts"] === undefined ? [`${c}.root`] : Object.keys(dict(dict(v)["parts"])).map((p) => `${c}.${p}`)));
  return [...new Set([...written, ...core.parts(model)])].filter((p) => model.context.instances?.[p] === undefined);
}

/** The parts that are components, in the theme's order. An instance part is a class on another component's root (ADR 0005 decision 4), so it is none. */
function partsOf(model: ThemeModel, core: Core, ctx: PrintContext, deepest: number): Part[] {
  const { pieces, skipped } = rulePieces(model, core, { ...ctx, report: () => {} }, { deepest, split: true });
  const said = new Set<Rule>();
  for (const { rule, why } of skipped) {
    // another kind of rule is not this module's
    if (rule.owner.kind !== "part" || said.has(rule)) continue;
    said.add(rule);
    ctx.report({ code: "styled-components.no-form", path: rule.source, problem: `the styled-components adapter cannot print the rule ${rule.source} (${why}), so it is left out of styled/components`, fix: "it is printed when the state or value reaches what the adapter can write; remove the rule to silence this" });
  }
  const components = dict(ctx.raw?.["components"]);
  const exported = new Map<string, string>();
  return namesOf(components, model, core).map((qualified) => {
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
const TYPES = `/** The props of a part's element, with the part's own axes. */
export type PartComponent<Tag extends string, Axes extends object> = IStyledComponent<"web", Omit<Tag extends ElementType ? ComponentPropsWithRef<Tag> : ComponentPropsWithRef<"div">, keyof Axes> & Axes>;
`;
const partTs = `type Styled = (tag: string) => { withConfig(options: object): { attrs(more: (props: Record<string, unknown>) => object): (css: string[]) => { displayName?: string } } };
type Helper<Axes extends object> = { (props?: Axes | null): { className: string }; readonly anchor: string };
const part = <Tag extends string, Axes extends object>(name: string, tag: Tag, helperOf: () => Helper<Axes>, css: string): PartComponent<Tag, Omit<Axes, "className">> => {
  const helper = helperOf();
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

/** The module's text, and its declarations. */
export function componentsModule(model: ThemeModel, core: Core, ctx: PrintContext, deepest: number, ts: boolean): { module: string; dts: string } {
  const note = (text: string): string => (ctx.minify === true ? "" : text);
  const parts = partsOf(model, core, ctx, deepest);
  // from this instance's `styled/` to the package's own folder
  const up = "../".repeat(1 + (ctx.subpath ?? "").split("/").filter((s) => s !== "").length);
  const helper = (component: string): string => `${core.camel(component)}Class`;
  const helpers = [...new Set(parts.map((p) => p.component))].map((c) => `import ${helper(c)} from "${up}components/${core.kebab(c)}.js";\n`).join("");
  const of = (p: Part): string => `${helper(p.component)}.${core.camel(p.part)}`;
  const head = `${note("// The components, one for each part. A module of its own, because it alone carries the directive.\n")}`;
  const types = 'import type { ComponentPropsWithRef, ElementType } from "react";\nimport type { IStyledComponent } from "styled-components";\n';
  const props = (p: Part): string => `Omit<NonNullable<Parameters<typeof ${of(p)}>[0]>, "className">`;
  const propsType = (p: Part): string => `export type ${p.name}Props = ${props(p)};\n`;
  const some = parts.length > 0;
  const module = [
    `"use client";\n${head}import * as sc from "styled-components";\n`,
    ts && some ? types : "",
    helpers,
    some ? 'import { LAYERS } from "./_layers.js";\n' : "",
    `\n${versionCheck(ts, note)}`,
    some ? `\nconst styled = ${ts ? "(ns.default.default ?? ns.default) as Styled" : "ns.default.default ?? ns.default"};\n${ts ? TYPES + partTs.replace("const part =", () => `${note(PART_NOTE)}const part =`) : note(PART_NOTE) + partJs}` : "\nexport {};\n",
    ...parts.map((p) => `\n${ts ? propsType(p) : ""}export const ${p.name} = /*#__PURE__*/ part("${p.name}", "${p.tag}", () => ${of(p)}, \`${literal(p.css)}\`);\n`),
  ].join("");
  const dts = some
    ? `${types}${helpers}\n${note("/** The props of a part's element, with the part's own axes. */\n")}${TYPES.slice(TYPES.indexOf("\n") + 1)}${parts.map((p) => `\n${propsType(p)}export declare const ${p.name}: PartComponent<"${p.tag}", ${p.name}Props>;\n`).join("")}`
    : "export {};\n";
  return { module, dts };
}
