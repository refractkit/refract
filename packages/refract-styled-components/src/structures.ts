// `styled/structures`: the theme's layout structures as components (`<Col span={6} md={{ span: 4 }}>`, ADR 0005 decision 8), in a module of their own. Each renders an element with what the class helper
// (`structures/<domain>.js`) gives for the same settings. Their rules are `GlobalStyle`'s, so these add no styles and import nothing of styled-components: no directive, and a server component renders them without sending
// their code.
import type { Core, PrintContext, ThemeModel } from "@refractkit/core/adapter";

const HEAD = "// The theme's structures as components: their settings are props, and a breakpoint's prop holds the settings from that width up. Their styles are in `GlobalStyle`.\n";
const PROPS_DOC = "/** A structure's settings, and for each breakpoint a prop with the settings from that width up. */\n";

/** The names React and HTML give an element's props: a breakpoint of one of these names gets no prop of its own, which would take the attribute's place. Compared without case. */
const ATTRIBUTES = new Set(
  (
    "about accept acceptCharset accessKey action allow allowFullScreen allowTransparency alt as async autoCapitalize autoComplete autoCorrect autoFocus autoPlay autoSave capture cellPadding cellSpacing challenge charSet checked children cite classID className cols colSpan " +
    "color content contentEditable contextMenu controls controlsList coords crossOrigin dangerouslySetInnerHTML data datatype dateTime decoding default defaultChecked defaultValue defer dir dirName disabled download draggable encType enterKeyHint exportparts fetchPriority form " +
    "formAction formEncType formMethod formNoValidate formTarget frameBorder headers height hidden high href hrefLang htmlFor httpEquiv id imageSizes imageSrcSet inert inlist inputMode integrity is itemID itemProp itemRef itemScope itemType key keyParams keyType kind label " +
    "lang list loading loop low manifest marginHeight marginWidth max maxLength media mediaGroup method min minLength multiple muted name nonce noValidate open optimum part pattern ping placeholder playsInline popover popoverTarget popoverTargetAction poster prefix preload " +
    "property radioGroup readOnly ref referrerPolicy rel required resource results rev reversed role rows rowSpan sandbox scope scoped scrolling seamless security selected shape size sizes slot span spellCheck src srcDoc srcLang srcSet start step style summary " +
    "suppressContentEditableWarning suppressHydrationWarning tabIndex target title translate type typeof unselectable useMap value vocab width wmode wrap"
  )
    .toLowerCase()
    .split(" "),
);
const taken = (name: string): boolean => ATTRIBUTES.has(name.toLowerCase()) || /^(on[A-Z]|data-|aria-)/.test(name);

interface Structure {
  domain: string;
  /** The component: `Row`, `Col`, `StackBar`, `GridCards`, `Container`. */
  name: string;
  /** Its helper's place in `structures/<domain>`'s default export, and where the theme writes it. */
  path: string[];
  source: string;
  settings: Set<string>;
  /** The breakpoints a setting can be given from. */
  points: Set<string>;
}

const upper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

function structuresOf(model: ThemeModel, core: Core): Structure[] {
  const found = new Map<string, Structure>();
  for (const rule of model.rules) {
    if (rule.owner.kind !== "structural") continue;
    const [domain, , kind, leaf] = rule.owner.path.split(".") as [string, string, string, string | undefined];
    let s = found.get(rule.owner.path);
    if (s === undefined) {
      // as the class is named: a column's by itself, a stack's and a grid's with what it is
      const name = upper(core.camel(kind === "columns" ? leaf! : leaf === undefined ? kind : `${kind.replace(/s$/, "")}-${leaf}`));
      const source = `${domain}.${kind === "columns" || leaf === undefined ? kind : `${kind}.${leaf}`}`;
      found.set(rule.owner.path, (s = { domain, name, path: (leaf === undefined ? [kind] : [kind, leaf]).map((p) => core.camel(p)), source, settings: new Set(), points: new Set() }));
    }
    for (const axis of Object.keys(rule.condition.axis ?? {})) {
      s.settings.add(axis);
      const from = rule.condition.at?.min;
      if (from !== undefined && rule.owner.responsive?.includes(axis) === true) s.points.add(from);
    }
  }
  return [...found.values()];
}

export interface Structures {
  module: string;
  dts: string;
  /** The components, and their props types with the shared one, for the barrel. */
  values: string[];
  types: string[];
}

/** Undefined for a theme with no structure: there is no module then. */
export function structuresModule(model: ThemeModel, core: Core, ctx: PrintContext, ts: boolean): Structures | undefined {
  const all = structuresOf(model, core);
  if (all.length === 0) return undefined;
  const min = ctx.minify === true;
  const note = (text: string): string => (min ? "" : text);
  const t = (type: string): string => (ts ? type : "");
  const json = (x: unknown): string => JSON.stringify(x);
  // from this instance's `styled/` to the package's own folder
  const up = "../".repeat(1 + (ctx.subpath ?? "").split("/").filter((s) => s !== "").length);
  const domains = [...new Set(all.map((s) => s.domain))];
  const local = (domain: string): string => `_${core.camel(domain)}`;
  const at = (s: Structure): string => s.path.map((p) => (/^[A-Za-z_$][\w$]*$/.test(p) ? `.${p}` : `[${json(p)}]`)).join("");

  const order = model.context.breakpoints.map((b) => b.name);
  const said = new Set<string>();
  const points = new Map(
    all.map((s) => [
      s,
      order.filter((point) => {
        if (!s.points.has(point)) return false;
        if (!s.settings.has(point) && !taken(point)) return true;
        const setting = [...s.settings][0]!;
        if (!said.has(point))
          ctx.report({ code: "styled-components.breakpoint-prop", path: `breakpoints.${point}`, problem: `the breakpoint ${point} is also ${s.settings.has(point) ? "a setting" : "an attribute of the element"}, so <${s.name}> has no ${point} prop for it`, fix: `write it in the setting's prop, ${setting}={{ ${point}: … }}, or rename the breakpoint to silence this` });
        said.add(point);
        return false;
      }),
    ]),
  );

  const helpers = (type: boolean): string => domains.map((d) => `import ${type ? "type " : ""}${local(d)} from "${up}structures/${core.kebab(d)}.js";\n`).join("");
  const props = `${note(PROPS_DOC)}export type StructureProps<Helper extends (...given: never[]) => unknown, Point extends string = never> = Omit<NonNullable<Parameters<Helper>[0]>, "className"> extends infer Settings
  ? Settings & { [P in Point]?: { [K in keyof Settings]?: Exclude<NonNullable<Settings[K]>, object> | undefined } | undefined }
  : never;
${all.map((s) => `export type ${s.name}Props = StructureProps<(typeof ${local(s.domain)})${s.path.map((p) => `[${json(p)}]`).join("")}${points.get(s)!.length === 0 ? "" : `, ${points.get(s)!.map(json).join(" | ")}`}>;\n`).join("")}`;
  const typeImports = 'import type { AsComponent } from "./scope.js";\n';

  const made = (s: Structure): string => `\nexport const ${s.name} = /*#__PURE__*/ structure${t(`<${s.name}Props>`)}(${json(s.name)}, () => ${local(s.domain)}${at(s)}, ${json(points.get(s))});\n`;
  const module = `${note(HEAD)}import { createElement, forwardRef } from "react";
${helpers(false)}${t(`${typeImports}\n${props}${"type Helper = ((given: object) => object) & Readonly<Record<symbol, object>>;\n"}`)}
const structure = ${t("<Own>")}(name${t(": string")}, helperOf${t(": () => unknown")}, points${t(": readonly string[]")})${t(": AsComponent<Own>")} => {
  const Structure = forwardRef(({ as = "div", ...props }${t(": Record<string, unknown>")}, ref) => {
    const helper = helperOf()${t(" as Helper")};
    const settings = Object.keys(helper[Symbol.for("refract.axes")]${t("!")});
    const given${t(": Record<string, unknown>")} = {};
    const rest${t(": Record<string, unknown>")} = {};
    for (const [key, value] of Object.entries(props))
      if (!points.includes(key)) (key === "className" || settings.includes(key) ? given : rest)[key] = value;
${note("    // a breakpoint's settings go into the helper's form, `{ span: { base: 6, md: 4 } }`, over what the setting's own prop says there\n")}    for (const point of points)
      for (const [setting, value] of Object.entries((props[point] ?? {})${t(" as object")})) {
        if (value == null) continue;
        const now = given[setting];
        given[setting] = { ...(typeof now === "object" ? now : { base: now }), [point]: value };
      }
    return createElement(as${t(" as string")}, { ...rest, ...helper(given), ref });
  });
  Structure.displayName = name;
  return Structure${t(" as unknown as AsComponent<Own>")};
};
${all.map(made).join("")}`;
  const dts = `${helpers(true)}${typeImports}\n${props}${all.map((s) => `export declare const ${s.name}: AsComponent<${s.name}Props>;\n`).join("")}`;
  return { module, dts, values: all.map((s) => s.name), types: ["StructureProps", ...all.map((s) => `${s.name}Props`)] };
}

/** The structures' names, each with where the theme writes it, for the check of what `styled/index` exports. */
export const structureNames = (model: ThemeModel, core: Core): [name: string, path: string][] => structuresOf(model, core).map((s) => [s.name, s.source]);
