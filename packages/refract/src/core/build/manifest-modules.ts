// The component modules (ADR 0005 decision 4; plan M1.T6.S12): `components/<kebab>.js` and `.d.ts` per component, printed by core into the class side writer's folder from the manifest data and the `varies` core gathered
// while it listed each part's properties (what the part varies by state or axis, the override warning's input, ADR 0007 decision 7). They import the shared runtime (`_runtime.js`): the data is literal, the code is `makePart`, so a bundle
// ships only the components it imports. The text equals the golden `button.js|d.ts`; `createHelpers` (the runtime) builds the same shape from the manifest at run time and a test calls both.
import { camel, kebab } from "../names/index.js";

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
/** `obj.k` or `obj["k"]`. */
const access = (obj: string, k: string): string => (isName(k) ? `${obj}.${k}` : `${obj}[${q(k)}]`);
const onOff = (a: { values: Value[] }): boolean => a.values.length > 0 && a.values.every((v) => typeof v === "boolean");
/** A literal union; a numeric-looking value also as a number (it is stringified at run time). */
const union = (xs: readonly Value[]): string => (xs.length === 0 ? "never" : xs.flatMap((x) => (typeof x === "string" && /^-?\d+(\.\d+)?$/.test(x) ? [q(x), x] : [q(x)])).join(" | "));

/** The two files of one component. `varies`: its parts' varied properties (theme part name to property to the states and axes). `targets`: the components that have an instance part sitting on it, as `component.part`. */
function moduleOf(name: string, c: Component, registry: Record<string, Mode>, varies: Record<string, Record<string, string[]>>, targets: readonly string[], instances: Record<string, string>): { js: string; types: string } {
  const C = up(camel(name));
  const axes = Object.entries(c.axes).map(([a, x]) => [camel(a), a, x] as const);
  const modes = Object.keys(c.modes).filter((m) => registry[m] !== undefined).map((m) => [camel(m), registry[m]!] as const);
  const parts = Object.entries(c.parts).map(([p, x]) => ({ name: p, id: camel(p), v: variable(camel(p)), part: x, own: axes.filter(([, , a]) => a.parts.includes(p)) }));
  const root = parts.find((p) => p.name === "root");

  // the JS
  const axisLine = ([k, , a]: (typeof axes)[number]): string => `${key(k)}: { attribute: ${q(a.attribute)}, values: ${list(a.values)}, default: ${q(a.default)}, parts: ${list(a.parts)}${a.responsive === undefined ? "" : `, responsive: ${inline(Object.entries(a.responsive).map(([b, at]) => `${key(b)}: ${q(at)}`))}`} }`;
  const js = [`import { ${root === undefined ? "lookup, makePart" : "callable, lookup, makePart"} } from "../_runtime.js";`, "", `const axes = ${object(axes.map(axisLine))};`, `const modes = ${object(modes.map(([k, m]) => `${key(k)}: { attribute: ${q(m.attribute)}, values: ${list(m.values)}, default: ${q(m.default)} }`))};`, ""];
  let noted = false;
  for (const p of parts) {
    const own = p.own.length === axes.length ? "axes" : p.own.length === 0 ? "axes: {}" : `axes: ${object(p.own.map(([k]) => `${key(k)}: ${access("axes", k)}`))}`;
    js.push(`const ${p.v} = /*#__PURE__*/ makePart({`, `  component: ${q(camel(name))}, part: ${q(p.id)}, anchor: ${q(p.part.anchor)}, className: ${q(p.part.className)}, ${own}, modes,`, `  attributes: ${list(p.part.attributes)},`, "});");
    if (!noted) js.push("// only what the part varies by state or axis, axes by their theme name (the override warning's input, ADR 0007 decision 7)");
    noted = true;
    js.push(`${p.v}.varies = ${object(Object.entries(varies[p.name] ?? {}).map(([prop, on]) => `${key(prop)}: ${list(on)}`))};`);
  }
  const named = (p: (typeof parts)[number], as: string): string => (p.v === as ? p.v : `${key(as)}: ${p.v}`);
  const entries = [...parts.map((p) => named(p, p.id)), "$axes: axes", `$modes: ${inline(modes.map(([k]) => `${key(k)}: ${access(access("modes", k), "values")}`))}`, "$part: (name) => lookup(parts, name)"];
  js.push("", `const parts = ${inline(parts.map((p) => named(p, p.name)))};`, `export default ${root === undefined ? "" : `/*#__PURE__*/ callable(${root.v}, `}{`, ...entries.map((e) => `  ${e},`), `}${root === undefined ? "" : ")"};`);

  // the types: the shared ones are imported from `_runtime.d.ts` (Q982)
  const T = (a: string): string => `${C}${up(a)}`;
  const used = new Set<string>(["PartHelper", "PartProps", "PartResult"]);
  const props = (p: (typeof parts)[number]): string => (p.own.length === 0 ? "PartProps" : `${C}${up(p.id)}Props`);
  const InstanceClass = `${C}InstanceClass`;
  const some = targets.length > 0;
  const mine = parts.filter((p) => p.part.instance !== undefined && instances[`${name}.${p.name}`] !== undefined);
  if (mine.length > 0) used.add("InstanceHelper");
  const body = axes.map(([k, , a]) => `export type ${T(k)} = ${onOff(a) ? "boolean" : union(a.values)};`);
  body.push("");
  for (const p of parts) {
    if (p.own.length === 0) continue;
    body.push(`export interface ${props(p)} extends PartProps {`);
    for (const [k, , a] of p.own) {
      if (a.responsive !== undefined) used.add("Responsive");
      body.push(`  ${key(k)}?: ${a.responsive === undefined ? T(k) : `Responsive<${T(k)}, ${Object.keys(a.responsive).map((b) => q(b)).join(" | ")}>`} | undefined;`);
    }
    body.push("}");
  }
  body.push(some ? `/** A class an instance part returned for this child (${targets.join(", ")}). */` : "/** A class an instance part returned for this child (none exists in this theme; the type is the contract). */", `export type ${InstanceClass} = string & { readonly __instanceOf: ${q(name)} };`, `export interface ${C}Overrides {`, "  // The utility families the theme lists would be keys here (none in this theme), so only `instance` exists.", `  instance?: ${InstanceClass}${some ? ` | { readonly className: ${InstanceClass} }` : ""} | undefined;`, "}", "");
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

const modeAlias = (k: string): string => `${up(k)}Mode`;

/** `_runtime.d.ts`: the types every component's `.d.ts` shares, printed once beside `_runtime.js` (Q982): the registry modes, the part helper, a part's result and props, the responsive and instance forms. */
function runtimeTypes(registry: Record<string, Mode>): string {
  const modes = Object.entries(registry).map(([k, m]) => [camel(k), m] as const);
  return [
    "// The types the component modules share, printed once beside `_runtime.js` (ADR 0005 decision 4).",
    ...modes.map(([k, m]) => `export type ${modeAlias(k)} = ${onOff(m) ? "boolean" : union(m.values)};`),
    "",
    ...(modes.length === 0 ? [] : ["/** The registry modes: set with the `scope({ … })` spread, not on a helper. */", "export interface ModeValues {", ...modes.map(([k]) => `  ${key(k)}?: ${modeAlias(k)} | undefined;`), "}"]),
    "/** Props any part helper takes: its axes. Registry modes go in the `scope({ … })` spread. */",
    "export interface PartProps {",
    "  /** Added after the part's own classes. */",
    "  className?: string | false | null | undefined;",
    "}",
    "/** A value or a breakpoint map: `base` is the plain attribute, a breakpoint writes its own even for the default value; `selector()` uses `base`. */",
    'export type Responsive<Value, Breakpoint extends string> = Value | { readonly [At in "base" | Breakpoint]?: Value | undefined };',
    "export type PartResult = { className: string } & { readonly [attribute: `data-${string}`]: string };",
    "export interface PartHelper<Props, Overrides> {",
    "  (props?: Props | null, overrides?: Overrides): PartResult;",
    "  readonly anchor: string;",
    "  readonly className: string;",
    "  readonly attributes: readonly string[];",
    '  /** The part\'s CSS selector for scripts: `.<anchor>[<attribute>="<value>"]`. */',
    "  selector(props?: Props | null): string;",
    "  readonly varies: Readonly<Record<string, readonly string[]>>;",
    "}",
    "/** An instance part: no props; its class is typed for the child it sits on. */",
    "export type InstanceHelper<Class> = { (props?: PartProps | null): PartResult & { readonly className: Class } } & PartHelper<PartProps, never>;",
    "",
  ].join("\n");
}

/** The files of every component: `components/<kebab>.js` and `.d.ts`, keyed by that path. `manifest`: the manifest data; `varies`: `component.part` to the part's varied properties (core gathers it with the manifest). */
export function modulesOf(manifest: Dict, varies: ReadonlyMap<string, Record<string, string[]>>): Record<string, string> {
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
  const out: Record<string, string> = Object.keys(components).length === 0 ? {} : { "_runtime.d.ts": runtimeTypes(registry) };
  for (const [name, c] of Object.entries(components)) {
    const own: Record<string, Record<string, string[]>> = {};
    for (const p of Object.keys(c.parts)) own[p] = varies.get(`${name}.${p}`) ?? {};
    const { js, types } = moduleOf(name, c, registry, own, targets[name] ?? [], instances);
    out[`components/${kebab(name)}.js`] = js;
    out[`components/${kebab(name)}.d.ts`] = types;
  }
  return out;
}
