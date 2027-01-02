// `manifest.json`, the contract part (ADR 0005 decisions 1 and 2; plan M1.T6.S8, S9): written once per theme by core from the model, the raw theme and the naming helper, whatever adapters are configured. It owns
// `manifest`, `theme`, `fonts`, `modes`, `breakpoints`, `containers`, `components`, `elements`, `scopes`, `structures`, `tokens`, `peers` and `outputs`; `presets` prints `{}` until M3; `utilities` holds what a part helper's overrides read (`overrides.ts`).
// The class side (a part's class string, an island's file) is each class-based adapter's, through its `markup` hook; a build without one lists the anchor as the class string (composed, ADR 0005 decision 3) and no island file.
import type { ResolvedConfig, ResolvedInstance, ResolvedTheme } from "../config/resolve.js";
import { componentVarName, containerAnchorName, kebab, mixinVarName, modeAttributeName, partVarName, variableName } from "../names/index.js";
import { padName } from "../names/pad.js";
import { hasOwn } from "../is-obj.js";
import { overlap } from "./peer-ranges.js";
import { varyingName } from "../model/varying.js";
import { layerNames } from "../names/layers.js";
import type { Container, ModeInfo, ThemeModel } from "../model/types.js";
import { fontsOf } from "./manifest-fonts.js";
import { componentsOf, elementsOf, listsOf, structuresOf } from "./manifest-components.js";
import type { OverrideFamily, Varied } from "./overrides.js";

type Dict = Record<string, unknown>;
/** What one printed instance tells the manifest: its adapter, its subpaths (main first, the instance's folder in front) and its contract. */
export interface Printed {
  instance: ResolvedInstance;
  adapter: string;
  exports: readonly string[];
  /** The `exports` hook's result as written: subpath to file or pattern, relative to the instance's folder. */
  targets: Readonly<Record<string, string>>;
  defaults: Readonly<Dict>;
  contract?: unknown;
  /** The class side this instance prints (its adapter's `markup` hook), subpaths as `exports` spells them (`./scopes/blue.css`), the instance's folder not yet in front. */
  markup?: { classes?: Readonly<Record<string, string>>; scopes?: Readonly<Record<string, string>> };
  /** The adapter's `peers`, for the instance's options. */
  peers?: Readonly<Record<string, string>>;
  /** The adapter's `capabilities.family`. */
  family?: string;
  /** It prints the `atomic` strategy. */
  atomic?: true;
}

/** An instance that prints the page's sheet: not one for shadow roots, not one with a prefix of its own. */
export const printsPage = ({ options }: ResolvedInstance, prefix: string): boolean => options["shadow"] === undefined && (options["prefix"] === undefined || options["prefix"] === prefix);
/** The one of a family that writes what its members share (the helpers, `derivations.js`): they speak of the page, so the first that prints the page's sheet, and with none the first. */
export const pageFirst = <T>(list: readonly T[], prefix: string, of: (x: T) => ResolvedInstance): T | undefined => list.find((x) => printsPage(of(x), prefix)) ?? list[0];

/** The class side's one writer: an instance that prints `atomic` before one that does not (its strings start with the class the other prints, so they serve both), then the first instance of the CSS family, in config order, that prints the parts' class strings, else the first of any adapter that does, else the first with a `markup` hook. */
export const classWriter = (every: readonly Printed[], prefix: string): Printed | undefined => {
  const printed = every.some((p) => p.atomic) ? every.filter((p) => p.atomic) : every;
  return pageFirst(printed.filter((p) => p.family !== undefined && p.markup?.classes !== undefined), prefix, (p) => p.instance) ?? printed.find((p) => p.markup?.classes !== undefined) ?? printed.find((p) => p.markup !== undefined);
};

/** The packages the instances' files import, sorted by name, each with the versions every instance takes; and the first instance that leaves none, with the range of those before it. */
export function peersOf(printed: readonly Printed[]): { peers: Record<string, string>; clash?: { name: string; by: Printed; range: string } } {
  const peers: Record<string, string> = {};
  for (const by of printed)
    for (const [name, range] of Object.entries(by.peers ?? {})) {
      const had = hasOwn(peers, name) ? peers[name] : undefined;
      const now = overlap(had ?? "*", range); // a lone range is written in the same form as a merged one
      if (now === undefined) return { peers, clash: { name, by, range: had! } };
      peers[name] = now;
    }
  return { peers: Object.fromEntries(Object.entries(peers).sort(([a], [b]) => (a < b ? -1 : 1))) };
}

const unit = (px: number, u: string): string => (u === "px" ? `${px}px` : `${px / 16}${u}`);
const query = (b: { feature: string; value: string }): string => `(${b.feature}: ${b.value})`;
/** A mode's entry: the values, the default and the keys of `bind` and `scheme` in the spelling the attribute and the toggles print (kebab: `high-contrast`); an on/off mode as the JSON printer has it. */
const mode = (name: string, m: ModeInfo, prefix: string): Dict => {
  const attribute = modeAttributeName(name, { prefix });
  if (m.kind === "onOff") return { attribute, values: [false, true], default: false, ...(m.bind !== undefined && { bind: { true: query(m.bind) } }) };
  const keyed = <T>(o: Readonly<Record<string, T>>, f: (v: T) => unknown): Dict => Object.fromEntries(Object.entries(o).map(([v, x]) => [kebab(v), f(x)]));
  return { attribute, values: m.values.map(kebab), default: kebab(m.default), ...(m.bind !== undefined && { bind: keyed(m.bind, query) }), ...(m.scheme !== undefined && { scheme: keyed(m.scheme, (x) => x) }) };
};
const container = (c: Container, prefix: string, rootSize: number): Dict => ({
  anchor: containerAnchorName(c.name, { prefix }),
  type: c.type,
  sizes: Object.fromEntries(Object.entries(c.sizes).map(([k, v]) => [k, v.unit === "px" ? v.value : v.value * rootSize])),
});

/** The containers in the order a container refinement ranks them, else as written. */
const inOrder = (all: readonly Container[], order: readonly string[] | undefined): Container[] => (order === undefined ? [...all] : order.flatMap((n) => all.filter((k) => k.name === n)));

/**
 * Every variable the build prints that is not a token: the generated part variables (`--_<prefix>-<component>-<part>-<property>[-<condition>]`, owner: the part, the property as written, the condition and the modes
 * the cells read), the component-local and mixin variables (`--df-button-gap`; owner: its path and the token it reads when it is a reference) and the private padding properties of the padded modes (`--df-_pad-size-1`; owner: the mode). A name a
 * printer would not spell (a condition with no name characters) is left out. Empty when the theme has none; the key is then absent.
 */
export function variablesOf(model: ThemeModel, prefix: string): Dict[] {
  const out: Dict[] = [];
  const seen = new Set<string>();
  const put = (name: string, kind: string, owner: Dict): void => {
    if (seen.has(name)) return;
    seen.add(name);
    out.push({ name, kind, owner });
  };
  for (const rule of model.rules) {
    if (rule.varying === undefined || (rule.owner.kind !== "part" && rule.owner.kind !== "global")) continue;
    const component = rule.owner.kind === "global" ? "" : rule.owner.path.replace(/^components\./, "");
    const part = rule.part ?? "root";
    for (const v of rule.varying) {
      const o = { prefix, ...(v.suffix !== "" && { condition: v.suffix }) };
      try {
        const name = v.hash !== undefined ? partVarName("g", v.hash, varyingName(v.property), o) : partVarName(component, part, varyingName(v.property), o);
        put(name, "generated", { part: v.hash !== undefined ? `globals.${rule.owner.path.replace(/^globals\.elements\./, "")}` : `${component}.${part}`, property: v.property, ...(v.suffix !== "" && { condition: v.suffix }), modes: [...v.modes] });
      } catch {
        // a condition with no name characters prints no variable
      }
    }
  }
  for (const r of model.rules)
    for (const d of r.declarations) {
      if (!d.property.startsWith("--components.")) continue;
      const path = d.property.slice(2);
      const p = path.split(".");
      const name = p[1] === "mixins" ? mixinVarName(p[2]!, p.slice(3).join("."), { prefix }) : componentVarName(p[1]!, p.slice(2).join("."), { prefix });
      put(name, "component", { property: path, ...(d.value.kind === "ref" && { token: d.value.path }) });
    }
  for (const [mode, info] of Object.entries(model.context.modes)) {
    if (info.padded !== true) continue;
    for (let k = 1; k <= (info.kind === "onOff" ? 1 : info.values.length - 1); k++) put(padName(mode, k, { prefix }), "private", { mode });
  }
  return out;
}

/** The manifest of one theme: the keys in the order the golden has them. */
/** `named`: whether a kind's references print its name, so its tokens print no variable (`reference: "name"`): `variable: null`. */
export function manifestOf(model: ThemeModel, config: ResolvedConfig, theme: ResolvedTheme, printed: readonly Printed[], named: (kind: string) => boolean, raw: Dict = {}, varies?: Map<string, Record<string, Varied>>, namespaces: Readonly<Record<string, string>> = {}, islands: readonly { name: string; model: ThemeModel }[] = [], trimmed: ReadonlySet<string> | null = null, utilities: Readonly<Record<string, OverrideFamily>> = {}, mixins?: readonly string[]): Dict {
  const prefix = config.prefix;
  const c = model.context;
  const variables = variablesOf(model, prefix);
  const deepest = (model.scopes ?? []).reduce((d, x) => Math.max(d, x.deepest), 1);
  const outputs: Dict = {};
  const peers = peersOf(printed).peers;
  for (const p of printed) {
    const folder = p.instance.subpath;
    // `.` is the instance's folder, any other subpath sits under it
    const subpaths = p.exports.map((k) => (folder === "" ? k : k === "." ? `./${folder}` : `./${folder}/${k.slice(2)}`));
    outputs[p.instance.name] = {
      adapter: p.adapter,
      ...(subpaths.length > 0 && { subpath: subpaths[0], subpaths }),
      options: { ...p.defaults, ...p.instance.options, ...(p.instance.minify && { minify: true }) },
      ...(p.contract !== undefined && { contract: p.contract }),
    };
  }
  const writer = classWriter(printed, prefix);
  const lists = listsOf(model);
  const inFolder = (p: Printed, k: string): string => (p.instance.subpath === "" ? k : `./${p.instance.subpath}/${k.slice(2)}`);
  const brand = modeAttributeName("brand", { prefix });
  const scopes: Dict = {};
  for (const x of model.scopes ?? []) {
    const file = writer?.markup?.scopes?.[x.name];
    scopes[x.name] = { route: "island", attributes: { [brand]: kebab(x.name) }, depth: x.depth, ...(file !== undefined && { file: inFolder(writer!, file) }) };
  }
  const generated = c.modes["brand"];
  if (generated?.generated === true && generated.kind === "values")
    for (const v of generated.values) {
      const sel = generated.selectors?.[v];
      // the selector too (ADR 0005 decision 2): a class prints as `class`, an attribute selector as one more attribute, anything else as `selector`
      const attr = sel === undefined ? null : /^\[([\w-]+)=(?:"([^"]*)"|'([^']*)'|([^\]"']*))\]$/.exec(sel);
      const cls = sel !== undefined && /^\.[\w-]+$/.test(sel);
      scopes[v] = { route: "mode", attributes: { [brand]: kebab(v), ...(attr !== null && { [attr[1]!]: attr[2] ?? attr[3] ?? attr[4] }) }, ...(cls && { class: sel!.slice(1) }), ...(sel !== undefined && !cls && attr === null && { selector: sel }) };
    }
  return {
    manifest: 1,
    theme: { name: theme.name, prefix, strategy: classWriter(printed, prefix)?.atomic && classWriter(printed, prefix)!.markup?.classes !== undefined ? "atomic" : "composed", root: config.root, layers: layerNames(deepest) },
    fonts: fontsOf(model, generated?.kind === "values" ? generated.values.slice(1) : [], islands),
    modes: Object.fromEntries(Object.entries(c.modes).filter(([, m]) => m.generated !== true).map(([k, m]) => [k, mode(k, m, prefix)])),
    breakpoints: Object.fromEntries(c.breakpoints.map((b) => [b.name, { px: b.px, query: `(width >= ${unit(b.px, c.queryUnit)})` }])),
    containers: Object.fromEntries(inOrder(c.containers, c.containerOrder).map((k) => [k.name, container(k, prefix, c.rootSize)])),
    components: componentsOf(model, raw, prefix, named, writer?.markup?.classes ?? {}, lists, varies, namespaces, Object.values(utilities).flatMap((f) => Object.keys(f.properties))),
    elements: elementsOf(model, raw, prefix),
    scopes,
    presets: {},
    structures: structuresOf(model, prefix, named, lists, namespaces),
    utilities: { ...utilities, ...(mixins?.length && { mixins }) },
    tokens: Object.fromEntries(model.tokens.map((t) => [t.path, { variable: named(t.kind) ? null : variableName(t.path, { prefix, namespaces }), kind: t.kind, ...(trimmed?.has(t.path) && { trimmed: true }), ...(t.description !== undefined && { $description: t.description }), ...(t.extensions !== undefined && { $extensions: t.extensions }) }])),
    ...(variables.length > 0 && { variables }),
    peers,
    outputs,
  };
}
