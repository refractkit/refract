// The component modules (ADR 0005 decision 4; plan M1.T6.S12): `components/<kebab>.js` and `.d.ts` per component, printed by core into the class side writer's folder from the manifest data and the `varies` core gathered
// while it listed each part's properties (what the part varies by state or axis, the override warning's input, ADR 0007 decision 7). They import the shared runtime (`_runtime.js`): the data is literal, the code is `makePart`, so a bundle
// ships only the components it imports. The text equals the golden `button.js|d.ts`; `createHelpers` (the runtime) builds the same shape from the manifest at run time and a test calls both.
import { camel, kebab } from "../names/index.js";
import type { OverrideFamily, Varied } from "./overrides.js";

type Dict = Record<string, unknown>;
type Value = string | boolean | null;
interface Axis {
  attribute: string;
  values: Value[];
  default: Value;
  parts: string[];
  responsive?: Record<string, string>;
}
interface Part {
  anchor: string;
  className: string;
  attributes: string[];
  instance?: string;
}
interface Mode {
  attribute: string;
  values: Value[];
  default: Value;
}
interface Component {
  axes: Record<string, Axis>;
  modes: Record<string, unknown>;
  parts: Record<string, Part>;
}

const q = JSON.stringify;
const RESERVED = new Set("axes modes parts lookup makePart callable arguments eval undefined NaN Infinity break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with yield let static await implements interface package private protected public".split(" "));
const isName = (k: string): boolean => /^[A-Za-z_$][\w$]*$/.test(k);
/** An object key: bare when it can be, else quoted. */
const key = (k: string): string => (isName(k) ? k : q(k));
/** A part's variable: its camel name, or that behind `_` when a reserved word or one of the module's own names. */
const variable = (name: string): string => (RESERVED.has(name) || !isName(name) ? `_${name}` : name);
const up = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const list = (xs: readonly unknown[]): string => `[${xs.map((x) => q(x)).join(", ")}]`;
/** An object literal: one entry (or none) on a line, more one per line with a trailing comma, as the golden has them. */
const object = (entries: readonly string[], indent = ""): string => (entries.length < 2 ? (entries.length === 0 ? "{}" : `{ ${entries[0]} }`) : `{\n${entries.map((e) => `${indent}  ${e},`).join("\n")}\n${indent}}`);
/** A one-line object literal. */
const inline = (entries: readonly string[]): string => (entries.length === 0 ? "{}" : `{ ${entries.join(", ")} }`);
const onOff = (a: { values: Value[] }): boolean => a.values.length > 0 && a.values.every((v) => typeof v === "boolean");
/** A literal union; a numeric-looking value also as a number (it is stringified at run time). */
const union = (xs: readonly Value[]): string => (xs.length === 0 ? "never" : xs.flatMap((x) => (typeof x === "string" && /^-?\d+(\.\d+)?$/.test(x) ? [q(x), x] : [q(x)])).join(" | "));

/** An axis as an object entry in a module's JS (`parts` for a component's axis; a responsive one lists its breakpoints' attributes). */
const axisJs = (k: string, a: Axis, withParts: boolean): string => `${key(k)}: { attribute: ${q(a.attribute)}, values: ${list(a.values)}, default: ${q(a.default)}${withParts ? `, parts: ${list(a.parts)}` : ""}${a.responsive === undefined ? "" : `, responsive: ${inline(Object.entries(a.responsive).map(([b, at]) => `${key(b)}: ${q(at)}`))}`} }`;
/** An axis as a prop of a part's props interface, its value type named `type`. */
const propLine = (k: string, type: string, a: Axis): string => `  ${key(k)}?: ${a.responsive === undefined ? type : `Responsive<${type}, ${Object.keys(a.responsive).map((b) => q(b)).join(" | ")}>`} | undefined;`;
/** The nested export of owners by their `path`: `leaf` prints a one-owner entry, `open` and `close` bracket a group. */
function tree<Row extends { path: string[] }>(rows: readonly Row[], depth: number, indent: string, leaf: (row: Row, head: string) => string, open: (head: string) => string, close: string): string[] {
  const lines: string[] = [];
  for (const h of [...new Set(rows.map((r) => r.path[depth]!))]) {
    const mine = rows.filter((r) => r.path[depth] === h);
    if (mine.length === 1 && mine[0]!.path.length === depth + 1) lines.push(`${indent}${leaf(mine[0]!, h)}`);
    else lines.push(`${indent}${open(h)}`, ...tree(mine, depth + 1, `${indent}  `, leaf, open, close), `${indent}${close}`);
  }
  return lines;
}

/** The two files of one component. `varies`: its parts' varied properties (theme part name to property to the states and axes). `targets`: the components that have an instance part sitting on it, as `component.part`. `families`: the utility families the types name; `carried`: those whose code the JS has. */
function moduleOf(name: string, c: Component, registry: Record<string, Mode>, varies: Record<string, Record<string, Varied>>, targets: readonly string[], instances: Record<string, string>, families: readonly string[], carried: readonly string[]): { js: string; types: string } {
  const C = up(camel(name));
  const axes = Object.entries(c.axes).map(([a, x]) => [camel(a), a, x] as const);
  const modes = Object.keys(c.modes).filter((m) => registry[m] !== undefined).map((m) => [camel(m), registry[m]!] as const);
  const parts = Object.entries(c.parts).map(([p, x]) => ({ name: p, id: camel(p), v: variable(camel(p)), part: x, own: axes.filter(([, , a]) => a.parts.includes(p)) }));
  const root = parts.find((p) => p.name === "root");

  // the JS: literal data over the runtime's `component` (the helper JS budget, M1.T6.S25)
  const varied = parts.filter((p) => Object.keys(varies[p.name] ?? {}).length > 0);
  const js = [`import { component${carried.length > 0 && varied.length > 0 ? ", varied" : ""} } from "../_runtime.js";`, ...carried.map((f) => `import ${familyVar(f)} from "../utilities/${kebab(f)}.js";`), ""];
  if (varied.length > 0)
    js.push(
      "// what each part varies by state or axis, axes by their theme name: the override warning's input, so filled in development only",
      "const varies = /*#__PURE__*/ (() => {",
      "  try {",
      `    if (process.env.NODE_ENV !== "production") return ${carried.length > 0 ? `varied.set(${q(camel(name))}, {` : "{"}`,
      ...varied.map((p) => `      ${key(p.name)}: ${inline(Object.entries(varies[p.name]!).map(([prop, on]) => `${key(prop)}: ${"on" in on ? (carried.length > 0 ? q(on) : list(on.on)) : list(on)}`))},`),
      carried.length > 0 ? `    }).get(${q(camel(name))});` : "    };",
      "  } catch {}",
      "  return {};",
      "})();",
      "",
    );
  const partJs = (p: (typeof parts)[number]): string => `${key(p.name)}: { ${p.id === p.name ? "" : `id: ${q(p.id)}, `}${p.part.anchor === p.part.className ? "" : `anchor: ${q(p.part.anchor)}, `}className: ${q(p.part.className)}, attributes: ${list(p.part.attributes)} }`;
  js.push(`export default /*#__PURE__*/ component(${q(camel(name))}, {`);
  if (axes.length > 0) js.push(`  axes: ${object(axes.map(([k, , a]) => axisJs(k, a, true)), "  ")},`);
  if (modes.length > 0) js.push(`  modes: ${inline(modes.map(([k, m]) => `${key(k)}: ${list(m.values)}`))},`); // the registry modes it reacts to, by their values (\`$modes\`); scope() writes them
  js.push(`  parts: ${object(parts.map(partJs), "  ")},`, varied.length > 0 ? "  varies," : "  varies: {},", ...(carried.length > 0 ? [`  utilities: [${carried.map(familyVar).join(", ")}],`] : []), "});", "");

  // the types: the shared ones are imported from `_runtime.d.ts` (Q982)
  const T = (a: string): string => `${C}${up(a)}`;
  const used = new Set<string>(["PartHelper", "PartProps", "PartResult"]);
  const props = (p: (typeof parts)[number]): string => (p.own.length === 0 ? "PartProps" : `${C}${up(p.id)}Props`);
  const InstanceClass = `${C}InstanceClass`;
  const some = targets.length > 0;
  const mine = parts.filter((p) => p.part.instance !== undefined && instances[`${name}.${p.name}`] !== undefined);
  if (mine.length > 0) used.add("InstanceHelper");
  if (families.length > 0) used.add("Utilities");
  const body = axes.map(([k, , a]) => `export type ${T(k)} = ${onOff(a) ? "boolean" : union(a.values)};`);
  body.push("");
  for (const p of parts) {
    if (p.own.length === 0) continue;
    body.push(`export interface ${props(p)} extends PartProps {`);
    for (const [k, , a] of p.own) {
      if (a.responsive !== undefined) used.add("Responsive");
      body.push(propLine(k, T(k), a));
    }
    body.push("}");
  }
  body.push(some ? `/** A class an instance part returned for this child (${targets.join(", ")}). */` : "/** A class an instance part returned for this child (none exists in this theme; the type is the contract). */", `export type ${InstanceClass} = string & { readonly __instanceOf: ${q(name)} };`, "/** Beside `instance`, the CSS properties of the families that the theme's `utilities` key lists. */", `export interface ${C}Overrides${families.length > 0 ? " extends Utilities" : ""} {`, `  instance?: ${InstanceClass}${some ? ` | { readonly className: ${InstanceClass} }` : ""} | undefined;`, "}", "");
  const helper = (p: (typeof parts)[number]): string => (instances[`${name}.${p.name}`] === undefined ? `PartHelper<${props(p)}, ${C}Overrides>` : `InstanceHelper<${up(camel(p.part.instance!))}InstanceClass>`);
  body.push(`declare const ${variable(camel(name))}: {`);
  if (root !== undefined) body.push(`  (props?: ${props(root)} | null, overrides?: ${C}Overrides): PartResult;`);
  for (const p of parts) body.push(`  readonly ${key(p.id)}: ${helper(p)};`);
  const axisType = ([k, , a]: (typeof axes)[number]): string => `${key(k)}: { readonly attribute: ${q(a.attribute)}; readonly values: readonly ${T(k)}[]; readonly default: ${q(a.default)}; readonly parts: readonly ${list(a.parts)}${a.responsive === undefined ? "" : `; readonly responsive: { ${Object.entries(a.responsive).map(([b, at]) => `readonly ${key(b)}: ${q(at)}`).join("; ")} }`} }`;
  body.push(axes.length === 0 ? "  readonly $axes: {};" : `  readonly $axes: {\n${axes.map((a) => `    readonly ${axisType(a)};`).join("\n")}\n  };`);
  for (const [k] of modes) used.add(modeAlias(k));
  body.push(`  readonly $modes: ${modes.length === 0 ? "{}" : `{ ${modes.map(([k]) => `readonly ${key(k)}: readonly ${modeAlias(k)}[]`).join("; ")} }`};`);
  for (const p of parts) body.push(`  $part(name: ${q(p.name)}): ${helper(p)};`);
  body.push("};", `export default ${variable(camel(name))};`);
  const imports = [`import type { ${[...used].sort().join(", ")} } from "../_runtime.js";`, ...[...new Set(mine.map((p) => p.part.instance!))].filter((t) => t !== name).map((t) => `import type { ${up(camel(t))}InstanceClass } from "./${kebab(t)}.js";`), ""];
  return { js: `${js.join("\n")}\n`, types: `${[...imports, ...body].join("\n")}\n` };
}

/** A family's import in a component module: `_spacing`, which none of the module's own names is. */
const familyVar = (f: string): string => `_${camel(f)}`;

/** `utilities/<family>.js` and `.d.ts`: what the components' overrides read to join a class name of the family, once for all of them. `prefix`: what the classes start with (`df-`). */
function familyOf(name: string, f: OverrideFamily, prefix: string): { js: string; types: string } {
  const F = up(camel(name));
  const record = (o: Readonly<Record<string, string>>): string => inline(Object.entries(o).map(([k, v]) => `${key(k)}: ${q(v)}`));
  const js = [
    "// what each property takes: the overrides' warnings read it, so filled in development only",
    "const values = /*#__PURE__*/ (() => {",
    "  try {",
    '    if (process.env.NODE_ENV !== "production") return [',
    ...f.values.map((s) => `      { properties: ${list(s.properties)}, values: ${list(s.values)}, conditions: ${list(s.conditions)} },`),
    "    ];",
    "  } catch {}",
    "})();",
    "",
    "export default {",
    `  prefix: ${q(prefix)},`,
    `  properties: ${record(f.properties)},`,
    `  exceptions: ${record(f.exceptions)},`,
    "  values,",
    "};",
    "",
  ];
  const nth = (what: string, i: number): string => `${F}${what}${i > 0 ? i + 1 : ""}`;
  // no `union`: a numeric name stays a string, since it is a key here
  const among = (s: OverrideFamily["values"][number]): string => s.conditions.map((x) => q(x)).join(" | ") || "never";
  const conditions = [...new Set(f.values.map(among))];
  const types = [
    'import type { Override } from "../_runtime.js";',
    "",
    ...conditions.map((c, i) => `export type ${nth("Condition", i)} = ${c};`),
    ...f.values.map((s, i) => `export type ${nth("Value", i)} = ${union(s.values)};`),
    "",
    `export interface ${F}Overrides {`,
    ...Object.keys(f.properties).map((p) => `  ${key(p)}?: ${f.values.flatMap((s, i) => (s.properties.includes(p) ? [`Override<${nth("Value", i)}, ${nth("Condition", conditions.indexOf(among(s)))}>`] : [])).join(" | ")} | undefined;`),
    "}",
    "/** The table the component modules read to name a class. */",
    `declare const ${familyVar(name)}: object;`,
    `export default ${familyVar(name)};`,
    "",
  ];
  return { js: js.join("\n"), types: types.join("\n") };
}

const modeAlias = (k: string): string => `${up(k)}Mode`;

/** `_runtime.d.ts`: the types every component's `.d.ts` shares, printed once beside `_runtime.js`: the registry modes, the part helper, a part's result and props, the responsive and instance forms. */
function runtimeTypes(registry: Record<string, Mode>, families: readonly string[]): string {
  const some = families.length > 0;
  const modes = Object.entries(registry).map(([k, m]) => [camel(k), m] as const);
  return [
    "// The types the component modules share, printed once beside `_runtime.js`.",
    ...families.map((f) => `import type { ${up(camel(f))}Overrides } from "./utilities/${kebab(f)}.js";`),
    ...modes.map(([k, m]) => `export type ${modeAlias(k)} = ${onOff(m) ? "boolean" : union(m.values)};`),
    "",
    "/** The registry modes: set with the `scope({ … })` spread, not on a helper. */",
    ...(modes.length === 0 ? ["export interface ModeValues {}"] : ["export interface ModeValues {", ...modes.map(([k]) => `  ${key(k)}?: ${modeAlias(k)} | undefined;`), "}"]),
    "/** Props any part helper takes: its axes. Registry modes go in the `scope({ … })` spread. */",
    "export interface PartProps {",
    "  /** Added after the part's own classes. */",
    "  className?: string | false | null | undefined;",
    "}",
    "/** A value or a breakpoint map: `base` is the plain attribute, a breakpoint writes its own even for the default value; `selector()` uses `base`. */",
    'export type Responsive<Value, Breakpoint extends string> = Value | { readonly [At in "base" | Breakpoint]?: Value | undefined };',
    ...(some
      ? [
          "/** An override: a value, or a map of conditions with `base` for none (`{ base: \"ink\", hover: \"brand\" }`). */",
          'export type Override<Value, Condition extends string> = Value | { readonly [When in "base" | Condition]?: Value | undefined };',
          "/** Every property a part's overrides take: the utility families the theme lists. */",
          `export interface Utilities extends ${families.map((f) => `${up(camel(f))}Overrides`).join(", ")} {}`,
          "/** A property a part varies: `on` its states and axes; an override with no condition of a property in `to` (with the sides it sets) `loses` these values. */",
          "export interface Varies { readonly on: readonly string[]; readonly to?: { readonly [property: string]: readonly string[] }; readonly loses?: readonly { readonly condition?: string; readonly axis?: string; readonly variable?: string }[] }",
        ]
      : []),
    "export type PartResult = { className: string } & { readonly [attribute: `data-${string}`]: string };",
    "export interface PartHelper<Props, Overrides> {",
    "  (props?: Props | null, overrides?: Overrides): PartResult;",
    "  readonly anchor: string;",
    "  readonly className: string;",
    "  readonly attributes: readonly string[];",
    `  /** What the part varies by state or axis (the override warning's input): filled in development, empty in a production bundle.${some ? " Lists in a build without override code." : ""} */`,
    `  readonly varies: Readonly<Record<string, ${some ? "Varies | " : ""}readonly string[]>>;`,
    "}",
    "/** An instance part: no props; its class is typed for the child it sits on. */",
    "export type InstanceHelper<Class> = { (props?: PartProps | null): PartResult & { readonly className: Class } } & PartHelper<PartProps, never>;",
    "",
    "// The functions `index.js` re-exports or `createHelpers` returns.",
    "/** A part's helper as `createHelpers` builds it from data: the props are not typed (the data is read at run time). */",
    `export interface DataPart { (props?: { readonly [prop: string]: unknown } | null, overrides?: { instance?: string | { readonly className: string } | undefined${some ? "; readonly [property: string]: unknown" : ""} }): PartResult; readonly anchor: string; readonly className: string; readonly attributes: readonly string[] }`,
    "/** A component from data: callable as its root; the parts, `$axes`, `$modes` and `$part` are on it. */",
    "// eslint-disable-next-line @typescript-eslint/no-explicit-any",
    "export type DataComponent = DataPart & { readonly [part: string]: any };",
    "/** What `portalProps` and `apply` need of a DOM element (a real `Element` fits; no DOM lib is required). */",
    "/** What `portalProps` reads of the trigger: the nearest element with an attribute. */",
    "export interface Trigger {",
    "  closest(selector: string): { getAttribute(name: string): string | null } | null;",
    "}",
    "export interface Host extends Trigger {",
    "  closest(selector: string): Host | null;",
    "  getAttribute(name: string): string | null;",
    "  readonly classList: { add(...names: string[]): void };",
    "  setAttribute(name: string, value: string): void;",
    "  removeAttribute(name: string): void;",
    "}",
    "/** What `scope()`, `elements.<name>()` and a part helper return: an optional class and `data-*` attributes; `toAttrs`, `toHtml` and `apply` take it. */",
    "export type ScopeAttributes = { readonly className?: string } & { readonly [attribute: `data-${string}`]: string };",
    "/** `scope` from data: a brand name, or an object of `brand` and mode values (not typed: the data is read at run time). */",
    "export type DataScopeInput = string | { readonly [name: string]: string | boolean | undefined };",
    "/** A structure's helper: props only, no overrides and no `varies`. */",
    "export interface StructureHelper<Props> {",
    "  (props?: Props | null): PartResult;",
    "  readonly anchor: string;",
    "  readonly className: string;",
    "  readonly attributes: readonly string[];",
    "}",
    "export interface Helpers {",
    "  readonly components: { readonly [component: string]: DataComponent };",
    "  scope(input?: DataScopeInput): ScopeAttributes;",
    "  portalHost(options?: { scope?: string | undefined; modes?: DataScopeInput | undefined }): ScopeAttributes;",
    "  portalProps(trigger: Trigger | null): ScopeAttributes;",
    "  lookup<T>(map: { readonly [name: string]: T }, name: string): T | undefined;",
    "  selector(helper: DataPart, props?: { readonly [prop: string]: unknown } | null): string;",
    "  toAttrs(result: ScopeAttributes): { class?: string } & { readonly [attribute: `data-${string}`]: string };",
    "  toHtml(result: ScopeAttributes): string;",
    "  apply(element: Host, result: ScopeAttributes): void;",
    "}",
    "/** The same helpers from the data of `manifest.json`, for script tags, several themes in one bundle and micro-frontends. */",
    "export declare const createHelpers: (manifest: object) => Helpers;",
    "export declare const lookup: Helpers[\"lookup\"];",
    "export declare const toAttrs: Helpers[\"toAttrs\"];",
    "export declare const toHtml: Helpers[\"toHtml\"];",
    "export declare const apply: Helpers[\"apply\"];",
    '/** A part\'s CSS selector for scripts: `selector(button.root, { kind: "solid" })` is `.<class>[<attribute>="solid"]` (a default value also matches no attribute; a component is its root part). */',
    "export declare function selector<Props>(part: { (props?: Props | null, ...rest: never[]): PartResult }, props?: Props | null): string;",
    "",
  ].join("\n");
}

/** Lines wrapped greedily at 120 columns, each indented. */
const fill = (items: readonly string[], indent: string): string => {
  const lines: string[] = [];
  let line = "";
  for (const item of items) {
    const next = line === "" ? item : `${line} ${item}`;
    if (line !== "" && indent.length + next.length > 120) {
      lines.push(line);
      line = item;
    } else line = next;
  }
  if (line !== "") lines.push(line);
  return lines.map((l) => `${indent}${l}`).join("\n");
};

/** `index.js` and `index.d.ts`: the theme data, `scope`, `elements`, the portal helpers and the `createHelpers` re-export. Tokens stay in the JSON. */
function indexOf(manifest: Dict): { js: string; types: string } {
  const theme = manifest["theme"] as { name: string; prefix: string; strategy: string; root: string; layers: string[] };
  const registry = Object.entries((manifest["modes"] ?? {}) as Record<string, Mode>).map(([k, m]) => [camel(k), m] as const);
  const scopes = Object.entries((manifest["scopes"] ?? {}) as Record<string, { route: string; attributes: Dict; class?: string }>);
  const elements = Object.entries((manifest["elements"] ?? {}) as Record<string, { selector: string; attributes: string[]; axes: Record<string, Axis> }>);
  const hasClass = scopes.some(([, s]) => s.class !== undefined);
  // what `scope()` reads, nothing more (the helper JS budget, M1.T6.S25): a brand's attributes and class, a mode's attribute and values; routes and defaults are in the manifest
  const scopeEntry = (s: (typeof scopes)[number][1]): string => `{ attributes: ${inline(Object.entries(s.attributes).map(([a, v]) => `${key(a)}: ${q(v)}`))}${s.class === undefined ? "" : `, class: ${q(s.class)}`} }`;
  const js = [
    `import { ${[elements.length > 0 ? "makePart" : "", "makePortalHost", "makePortalProps", "makeScope"].filter(Boolean).join(", ")} } from "./_runtime.js";`,
    "",
    "export const theme = {",
    `  name: ${q(theme.name)},`,
    `  prefix: ${q(theme.prefix)},`,
    `  strategy: ${q(theme.strategy)},`,
    `  root: ${q(theme.root)},`,
    "  layers: [",
    fill(theme.layers.map((l) => `${q(l)},`), "    "),
    "  ],",
    "};",
    registry.length === 0 ? "const registry = {};" : `const registry = {\n${registry.map(([k, m]) => `  ${key(k)}: { attribute: ${q(m.attribute)}, values: ${list(m.values)} },`).join("\n")}\n};`,
    scopes.length === 0 ? "const scopes = {};" : `const scopes = ${object(scopes.map(([n, s]) => `${key(n)}: ${scopeEntry(s)}`))};`,
    "",
    "/** The one markup helper, for any element: `<main {...scope({ theme: \"dark\" })}>`, `<section {...scope(\"blue\")}>` (the brand",
    " *  shorthand), `scope({ brand: \"blue\", tone: \"danger\" })`. A brand's markup form is the same for an island and a brand-mode child. */",
    "export const scope = /*#__PURE__*/ makeScope(scopes, registry);",
    "/** A portal's host attributes, and the nearest scope and mode values of its trigger: separate, so a bundle without portals leaves them out. */",
    "export const portalHost = /*#__PURE__*/ makePortalHost(scope);",
    "export const portalProps = /*#__PURE__*/ makePortalProps(scopes, registry);",
  ];
  if (elements.length === 0) js.push("/** Global elements with attributes of their own: none in this theme. */", "export const elements = {};");
  else {
    js.push(
      "/** An element's attributes only (an element has no class of its own). */",
      "const element = (def) => {",
      '  const part = makePart({ ...def, component: "elements", className: "", modes: {} });',
      "  const helper = (props) => ((({ className, ...attributes }) => attributes)(part(props)));",
      "  helper.attributes = part.attributes;",
      "  return helper;",
      "};",
      "/** Global elements with attributes of their own: `elements.<name>({ axis: value })` writes the attributes. */",
      "export const elements = {",
      ...elements.map(([n, e]) => `  ${key(camel(n))}: element({ part: ${q(n)}, anchor: ${q(e.selector)}, axes: ${object(Object.entries(e.axes).map(([a, x]) => axisJs(camel(a), x, false)), "  ")}, attributes: ${list(e.attributes)} }),`),
      "};",
    );
  }
  js.push(
    "/** The same helpers from the data of `manifest.json`, for script tags and several themes in one bundle. */",
    'export { apply, createHelpers, selector, toAttrs, toHtml } from "./_runtime.js";',
    "",
  );

  const names = scopes.map(([n]) => q(n)).join(" | ");
  const elementProps = (n: string): string => `${up(camel(n))}ElementProps`;
  const types = [
    `import type { ${registry.length === 0 ? "Trigger" : "ModeValues, Trigger"} } from "./_runtime.js";`,
    "",
    "export interface ThemeData {",
    "  readonly name: string;",
    `  readonly prefix: ${q(theme.prefix)};`,
    '  readonly strategy: "composed" | "atomic";',
    '  readonly root: ":root" | ":host";',
    "  readonly layers: readonly string[];",
    "}",
    "export declare const theme: ThemeData;",
    "",
    `export type ScopeName = ${names === "" ? "never" : names};`,
    hasClass ? "export type Attributes = { readonly className?: string } & { readonly [attribute: `data-${string}`]: string };" : "export type Attributes = { readonly [attribute: `data-${string}`]: string };",
    "",
    "/** The one markup helper: a brand name, or an object of `brand` and registry modes. */",
    registry.length === 0 ? "export type ScopeInput = ScopeName | { readonly brand?: ScopeName | undefined };" : "export type ScopeInput = ScopeName | ({ readonly brand?: ScopeName | undefined } & ModeValues);",
    "export declare const scope: (input?: ScopeInput) => Attributes;",
  ];
  if (elements.length === 0) types.push("export declare const elements: {};");
  else {
    for (const [n, e] of elements) types.push(`export interface ${elementProps(n)} {`, ...Object.entries(e.axes).map(([a, x]) => `  ${key(camel(a))}?: ${onOff(x) ? "boolean" : union(x.values)} | undefined;`), "}");
    types.push("export declare const elements: {", ...elements.map(([n]) => `  readonly ${key(camel(n))}: { (props?: ${elementProps(n)} | null): Attributes; readonly attributes: readonly string[] };`), "};");
  }
  types.push(
    `export declare const portalHost: (options?: { scope?: ScopeName | undefined; modes?: ${registry.length === 0 ? "{ readonly [mode: string]: never }" : "ModeValues"} | undefined }) => Attributes;`,
    "export declare const portalProps: (trigger: Trigger | null) => Attributes;",
    'export { apply, createHelpers, selector, toAttrs, toHtml } from "./_runtime.js";',
    "",
  );
  return { js: js.join("\n"), types: types.join("\n") };
}

interface Structure {
  anchor: string;
  className: string;
  attributes: string[];
  axes: Record<string, Axis>;
}
const isStructure = (x: unknown): x is Structure => typeof x === "object" && x !== null && typeof (x as Dict)["anchor"] === "string";

/** `structures/<domain>.js` and `.d.ts`: `layout.columns.row()`, `layout.columns.col({ span: 6 })`, `layout.stacks.<name>()`, `layout.grids.<name>()`, `layout.container()`. Each is a part helper with no states: an anchor, a class and the attribute axes (a responsive one takes the form: a value or `{ base?, <breakpoint>? }`). */
function structureOf(domain: string, settings: Record<string, unknown>): { js: string; types: string } {
  const D = up(camel(domain));
  // one entry per owner, `path` its keys in the default export: ["columns", "col"], ["container"]
  const owners: { path: string[]; v: string; owner: Structure }[] = [];
  for (const [setting, value] of Object.entries(settings))
    if (isStructure(value)) owners.push({ path: [camel(setting)], v: camel(setting), owner: value });
    else for (const [name, owner] of Object.entries(value as Dict)) if (isStructure(owner)) owners.push({ path: [camel(setting), camel(name)], v: `${camel(setting)}${up(camel(name))}`, owner });
  const axisType = (o: { path: string[] }, a: string): string => `${D}${o.path.map(up).join("")}${up(camel(a))}`;
  const js = [`import { makePart } from "../_runtime.js";`, ""];
  for (const { path, v, owner } of owners) {
    const axes = Object.entries(owner.axes).map(([a, x]) => axisJs(camel(a), x, false));
    js.push(`const ${v} = /*#__PURE__*/ makePart({`, `  component: ${q(camel(domain))}, part: ${q(path.join("."))}, anchor: ${q(owner.anchor)}, className: ${q(owner.className)}, axes: ${object(axes, "  ")}, modes: {},`, `  attributes: ${list(owner.attributes)},`, "});");
  }
  js.push("", "export default {", ...tree(owners, 0, "  ", (r, h) => `${r.v === h ? h : `${key(h)}: ${r.v}`},`, (h) => `${key(h)}: {`, "},"), "};", "");

  const responsive = owners.some((o) => Object.values(o.owner.axes).some((x) => x.responsive !== undefined));
  const types: string[] = [`import type { PartProps, StructureHelper${responsive ? ", Responsive" : ""} } from "../_runtime.js";`, ""];
  const propsOf = (o: (typeof owners)[number]): string => (Object.keys(o.owner.axes).length === 0 ? "PartProps" : `${D}${o.path.map(up).join("")}Props`);
  for (const o of owners) {
    const entries = Object.entries(o.owner.axes);
    if (entries.length === 0) continue;
    for (const [a, x] of entries) {
      if (!onOff(x) && x.values.some((v) => typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v))) types.push(`/** A number as the value: data-driven numbers need a cast (\`n as ${axisType(o, a)}\`), a literal is checked. */`);
      types.push(`export type ${axisType(o, a)} = ${onOff(x) ? "boolean" : union(x.values)};`);
    }
    types.push(`export interface ${propsOf(o)} extends PartProps {`);
    for (const [a, x] of entries) types.push(propLine(camel(a), axisType(o, a), x));
    types.push("}");
  }
  types.push(`declare const ${variable(camel(domain))}: {`, ...tree(owners, 0, "  ", (r) => `readonly ${key(r.path[r.path.length - 1]!)}: StructureHelper<${propsOf(r)}>;`, (h) => `readonly ${key(h)}: {`, "};"), "};", `export default ${variable(camel(domain))};`, "");
  return { js: js.join("\n"), types: types.join("\n") };
}

/** The files of every component: `components/<kebab>.js` and `.d.ts`, keyed by that path. `manifest`: the manifest data; `varies`: `component.part` to the part's varied properties (core gathers it with the manifest). `carried`: the utility families whose override code the helpers have; the types and the files are the same whichever they are. */
export function modulesOf(manifest: Dict, varies: ReadonlyMap<string, Record<string, Varied>>, carried: readonly string[]): Record<string, string> {
  const components = manifest["components"] as Record<string, Component>;
  const registry = (manifest["modes"] ?? {}) as Record<string, Mode>;
  const instances: Record<string, string> = {};
  const targets: Record<string, string[]> = {};
  for (const [name, c] of Object.entries(components))
    for (const [p, part] of Object.entries(c.parts))
      if (part.instance !== undefined && components[part.instance] !== undefined) {
        instances[`${name}.${p}`] = part.instance;
        (targets[part.instance] ??= []).push(`${camel(name)}.${camel(p)}`);
      }
  const index = indexOf(manifest);
  const utilities = Object.entries((manifest["utilities"] ?? {}) as Record<string, OverrideFamily>).filter(([f]) => f !== "mixins");
  const families = utilities.map(([f]) => f);
  const { prefix } = manifest["theme"] as { prefix: string };
  const out: Record<string, string> = { "_runtime.d.ts": runtimeTypes(registry, families), "index.js": index.js, "index.d.ts": index.types };
  for (const [name, c] of Object.entries(components)) {
    const own: Record<string, Record<string, Varied>> = {};
    for (const p of Object.keys(c.parts)) own[p] = varies.get(`${name}.${p}`) ?? {};
    const { js, types } = moduleOf(name, c, registry, own, targets[name] ?? [], instances, families, families.filter((f) => carried.includes(f)));
    out[`components/${kebab(name)}.js`] = js;
    out[`components/${kebab(name)}.d.ts`] = types;
  }
  for (const [name, f] of utilities) {
    const { js, types } = familyOf(name, f, prefix === "" ? "" : `${prefix}-`);
    out[`utilities/${kebab(name)}.js`] = js;
    out[`utilities/${kebab(name)}.d.ts`] = types;
  }
  for (const [domain, settings] of Object.entries((manifest["structures"] ?? {}) as Record<string, Record<string, unknown>>)) {
    const { js, types } = structureOf(domain, settings);
    out[`structures/${kebab(domain)}.js`] = js;
    out[`structures/${kebab(domain)}.d.ts`] = types;
  }
  return out;
}
