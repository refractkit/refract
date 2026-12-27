// The derivation data in the shape the derivations module holds (ADR 0008 decision 6, Q261), written from core's neutral data (`model.derivations`): names through `core.variableName`, printed forms as the sheets print
// them (the declarations `tokenBlock` and `scopeBlock` plan, so the data cannot say what the CSS does not), colours spelled as `oklch()`, layer names as the CSS layers. The golden is
// `packages/theme-fixtures/golden/expected/css-only/derivations.json`.
import type { Core, DerivationScale, PrintContext, ThemeModel } from "@refractkit/core/adapter";
import { layerNames } from "./layers.js";
import { hashOf } from "./printed-hash.js";
import { PRINTED_MIN } from "./printed-min.js";
import { RETHEME_APPLY_SOURCE } from "./retheme-apply-source.js";
import { RETHEME_SOURCE } from "./retheme-source.js";
import { modeSelector, scopeBlock, varNames } from "./tokens.js";
import type { Block, DeclRecord } from "./tokens.js";

type Json = Record<string, unknown>;

/** A pin as the text the sheet prints for it (a number of px is `20px`, in a rem slot `1.25rem`), so `retheme` writes a pinned step as it is. */
/** A step's cells where a scale pins it: the cells whose pin differs from the base's (no `v`: it follows the seed there), then the base's own. */
function pinCells(path: string, scale: string | undefined, scales: Readonly<Record<string, DerivationScale>>, rootSize: number): Json {
  const sc = scale === undefined ? undefined : scales[scale];
  if (sc === undefined || (sc.at === undefined && sc.cells === undefined)) return {};
  const step = path.slice(scale!.length + 1);
  const text = (v: number | string | undefined): Json => (v === undefined ? {} : { v: pinText(v, sc.unit, rootSize) });
  const own = (sc.cells ?? []).filter((c) => c.at[step] !== sc.at?.[step]);
  return own.length === 0 && sc.at?.[step] === undefined ? {} : { cells: [...own.map((c) => ({ modes: c.modes, ...text(c.at[step]) })), text(sc.at?.[step])] };
}
const pinText = (v: number | string, unit: string | null, rootSize: number): string =>
  typeof v === "string" ? v : unit === "rem" ? `${Math.round((v / rootSize) * 1e4) / 1e4 || v / rootSize}rem` : unit === "px" || unit === "ms" ? `${v}${unit}` : String(v);

/** The data of the module: `{ prefix, layer, rootSize, modes, scopes, seeds, tokens, resolved, ladders, scales }` (the golden's `data`), and the names of the functions it uses. */
export function derivationData(model: ThemeModel, core: Core, ctx: PrintContext, block: Block, full: Block = block): { data: Json; functions: string[] } | undefined {
  const d = model.derivations;
  if (d === undefined) return undefined;
  const prefix = ctx.prefix;
  const name = (path: string): string => core.variableName(path, { prefix });
  const modes: Json = {};
  // The generated `brand` mode is not in the data and is named nowhere in it (Q857, ADR 0003 decision 9: `retheme`'s base is always the root theme, at the default brand): its declarations other than the root's are dropped, `dep` lists no
  // brand, and a cell read at a brand value is dropped, the default brand's cell keeping its other modes. So every mode the data names is in `modes`.
  const generated = new Set(Object.entries(model.context.modes).filter(([, info]) => info.generated === true).map(([m]) => m));
  /** A printed expression at the default brand: a leg run `var(--p-brand-default, X) var(--p-brand-a, Y) …` is X (the other legs are the brands', which `retheme` does not print). */
  const brandToggles = [...generated].flatMap((m) => ((model.context.modes[m] as { values?: readonly string[] }).values ?? []).map((v) => core.toggleName(m, v, { prefix })));
  const atDefaultBrand = (text: string): string => {
    const open = (at: number): { name: string; inner: string; end: number } | undefined => {
      const name = brandToggles.find((n) => text.startsWith(`var(${n}, `, at));
      if (name === undefined) return undefined;
      const from = at + name.length + 6;
      let depth = 1, i = from;
      for (; i < text.length && depth > 0; i++) depth += text[i] === "(" ? 1 : text[i] === ")" ? -1 : 0;
      return { name, inner: text.slice(from, i - 1), end: i };
    };
    let out = "";
    for (let i = 0; i < text.length; ) {
      const first = open(i);
      if (first === undefined) {
        out += text[i++];
        continue;
      }
      // the whole run of legs: the first is the default brand's (the registry puts the default first)
      out += atDefaultBrand(first.inner);
      i = first.end;
      for (let next = text[i] === " " ? open(i + 1) : undefined; next !== undefined; next = text[i] === " " ? open(i + 1) : undefined) i = next.end;
    }
    return out;
  };
  for (const [m, info] of Object.entries(model.context.modes).sort((a, b) => a[1].order - b[1].order)) {
    if (info.generated === true) continue;
    modes[m] = {
      attribute: core.modeAttributeName(m, { prefix }),
      values: info.kind === "values" ? [...info.values] : [false, true],
      default: info.kind === "values" ? info.default : false,
      // the toggle variables of the mode's values, in the order a toggle expression lists them (a boolean mode: on, off)
      toggles: (info.kind === "values" ? [...info.values] : [true, false]).map((w) => [w, core.toggleName(m, w === true ? "on" : w === false ? "off" : w, { prefix })]),
      // the selector of each value's block, as the sheet writes it (a copy of a mode block under a selector is this one under it)
      selectors: (info.kind === "values" ? [...info.values] : [false, true]).map((w) => [w, modeSelector(core, prefix, m, w)]),
      // the selectors of the parts that fix a value (`sets`, ADR 0003 decision 6), the rule's list: a copy of the rule under another selector is this one under it
      ...(block.sets.some((x) => x.mode === m) && { sets: block.sets.filter((x) => x.mode === m).map((x) => [x.value, x.selectors]) }),
      ...(info.kind === "values" && info.bind !== undefined && { bind: Object.fromEntries(Object.entries(info.bind).map(([v, b]) => [v, `(${b.feature}: ${b.value})`])) }),
    };
  }
  // the default brand's block and the toggle names of the brands: the root's values are at the default brand, so `retheme` reads a toggle run as its default leg and writes that block again
  const brandMode = [...generated][0];
  const brand = brandMode === undefined ? undefined : ` :where(${modeSelector(core, prefix, brandMode, (model.context.modes[brandMode] as { default: string }).default)})`;
  const scopes: Json = {};
  const islandDecls = new Map<string, (DeclRecord & { path: string })[]>();
  for (const s of model.scopes ?? []) {
    const island = s.model;
    if (island === undefined || s.changed.length === 0) continue;
    scopes[s.name] = { attribute: core.modeAttributeName("brand", { prefix }), value: s.name, depth: s.depth };
    for (const r of scopeBlock(island, core, prefix, ctx.rootSize, [], { pruned: block.pruned }).decls) islandDecls.set(r.path, [...(islandDecls.get(r.path) ?? []), r]);
  }
  // the variables a declaration's text reads, back to the tokens they name (toggles are no token)
  const pathOf = new Map(model.tokens.map((t) => [name(t.path), t.path] as const));
  const refsOf = (text: string): string[] => [...new Set(varNames(text).flatMap((v) => pathOf.get(v) ?? []))];

  const tokenModes = new Map(model.tokens.map((t) => [t.path, t.vary ?? []] as const));
  // the modes a token varies by, in the model, that its printed declaration does not depend on (an alias of a moded token) and that no printed declaration of it is for: the sheet leaves it out of that mode's blocks (Q1376), so `retheme` writes it there
  const extra = (path: string, printed: readonly DeclRecord[]): string[] => (tokenModes.get(path) ?? []).filter((m) => !d.tokens[path]!.dep.includes(m) && !printed.some((r) => r.mode === m && r.scope === undefined && r.bind !== true));
  const tokens: Json = {};
  for (const [path, t] of Object.entries(d.tokens)) {
    // `full` plans every token, `block` the printed ones (`tokens: used` trims the sheet, not the data: `retheme` works out a token the sheet leaves out and writes only the printed ones, Q1034)
    const own = full.decls.get(path);
    if (own === undefined) continue; // a token the sheet leaves out (reported by the css adapter)
    const records = [...own, ...(islandDecls.get(path) ?? [])].filter((r) => r.mode === undefined || !generated.has(r.mode));
    // the token has a declaration in the default brand's block (`[data-df-brand="default"]`): `retheme` writes that block again, over the modes the token depends on
    const atBrand = own.some((r) => r.scope === undefined && r.bind !== true && r.mode !== undefined && generated.has(r.mode) && r.modeValue === (model.context.modes[r.mode] as { default?: string }).default);
    tokens[path] = {
      variable: name(path),
      ...(!block.decls.has(path) && { off: true }),
      ...(atBrand && { brand: true }),
      form: t.form,
      ...(t.seed !== undefined && { seed: t.seed }),
      dep: t.dep.filter((m) => !generated.has(m)),
      ...(extra(path, own).length > 0 && { vary: extra(path, own) }),
      ...(t.scale !== undefined && { scale: t.scale }),
      ...pinCells(path, t.scale, d.scales, ctx.rootSize),
      decls: records.map((r) => ({
        ...(t.form === "expression" ? { text: atDefaultBrand(r.value), refs: refsOf(atDefaultBrand(r.value)) } : { value: atDefaultBrand(r.value) }),
        ...(r.mode !== undefined && { mode: r.mode, modeValue: r.modeValue }),
        ...(r.bind === true && { bind: true }),
        ...(r.scope !== undefined && { scope: r.scope }),
      })),
    };
  }
  const resolved: Json = {};
  for (const [path, r] of Object.entries(d.resolved)) {
    const { cells, ...rest } = r;
    // a cell at a brand value other than the default is the brand's; the default brand's is the root's with the brand left out
    const kept = cells.flatMap((c) => {
      const brandIn = c.modes === undefined ? undefined : Object.keys(c.modes).find((m) => generated.has(m));
      if (brandIn === undefined) return [c];
      if (c.modes![brandIn] !== (model.context.modes[brandIn] as { default?: string }).default) return [];
      const rest2 = Object.fromEntries(Object.entries(c.modes!).filter(([m]) => m !== brandIn));
      return [{ ...c, modes: Object.keys(rest2).length === 0 ? undefined : rest2 }];
    });
    resolved[path] = { ...rest, cells: kept.map((c) => ({ ...(c.scope !== undefined && { scope: c.scope }), ...(c.modes !== undefined && { modes: c.modes }), chain: [...c.chain], value: core.spell(c.colour, "oklch") })) };
  }
  return {
    data: { prefix, layer: layerNames(1).find((n) => /^refract\.scopes\.runtime$/.test(n))!, rootSize: ctx.rootSize, modes, ...(brand !== undefined && { brand }), scopes, seeds: d.seeds, tokens, resolved, ladders: d.ladders, scales: d.scales },
    functions: d.functions.map((f) => f.name),
  };
}

/** The `Seeds` type: the seed paths as the nested partial raw theme (a group's `base` may also be written as the group itself). */
function seedsType(keys: readonly string[], typeOf: (k: string) => string): string {
  interface Node {
    own?: string;
    kids: Map<string, Node>;
  }
  const root: Node = { kids: new Map() };
  for (const k of keys) {
    let n = root;
    for (const part of k.split(".")) {
      if (!n.kids.has(part)) n.kids.set(part, { kids: new Map() });
      n = n.kids.get(part)!;
    }
    n.own = typeOf(k);
  }
  const print = (n: Node, indent: string): string => {
    const lines = [...n.kids].map(([name, kid]) => {
      const group = kid.kids.get("base");
      const body = kid.kids.size === 0 ? kid.own! : `{\n${print(kid, indent + "  ")}\n${indent}}`;
      return `${indent}${JSON.stringify(name)}?: ${group?.own !== undefined && group.kids.size === 0 ? `${group.own} | ` : ""}${body};`;
    });
    return lines.join("\n");
  };
  return `export interface Seeds {\n${print(root, "  ")}\n}`;
}

/** What the module's functions take, for the `.d.ts` (a function's name is what its unit exports, ADR 0008 decision 6). */
const SIGNATURES: Readonly<Record<string, string>> = {
  normalize: "(colour: Colour, seed?: boolean) => Colour",
  ladder: "(seed: Colour, l: number, c: number, h: number) => Colour",
  parseColour: "(text: string) => Colour | undefined",
  ladderLightness: "(label: number, anchor: number, lightness: number, neutral: boolean) => number",
  alpha: "(colour: Colour, opacity: number) => Colour",
  contrast: '(background: Colour | readonly Colour[], candidates: readonly Colour[], method?: "wcag2" | "apca") => { index: number; best: number; second: number }',
  adjust: "(colour: Colour, dials: { l?: number; c?: number; h?: number }) => Colour",
  shift: "(colour: Colour, points: number) => Colour",
  modular: "(base: number, ratio: number, exponent: number, precision: number) => number",
  multiples: "(base: number, factor: number, precision?: number) => number",
};

/** The shape of `data`, written once for the `.d.ts`: what the entries hold, as the data prints them. */
const DATA_TYPES = [
  "export interface Cell { scope?: string; modes?: Record<string, string | boolean>; chain: string[]; value: string }",
  "export interface Step { fn: string; args: unknown[] }",
  "interface ResolvedBase { source: string; cells: Cell[] }",
  "export type Resolved =",
  '  | (ResolvedBase & { fn: "ladder"; label?: number; l?: number; c?: number; h?: number; pin?: true; anchor?: true })',
  '  | (ResolvedBase & { fn: "ladder"; pin: string })',
  "  | (ResolvedBase & { fn: string; args: unknown[] })",
  '  | (ResolvedBase & { fn: "chain"; steps: Step[] });',
  "export interface Seed { token: string | null; value?: string | number; px?: number; unit?: string | null; live?: true }",
  'export interface Decl { text?: string; refs?: string[]; value?: string; mode?: string; modeValue?: string | boolean; bind?: true; scope?: string }',
  "/** `off`: the sheet leaves this token out (tokens: used). retheme works it out and never writes it. */",
  'export interface TokenData { variable: string; form: "seed" | "value" | "expression"; seed?: string; dep: string[]; vary?: string[]; scale?: string; cells?: { modes?: Record<string, string>; v?: string }[]; off?: true; brand?: true; decls: Decl[] }',
  'export interface Scale { curve: string; base: string; ratio?: string; unit: string | null; px?: number; precision?: number; steps: Record<string, number>; at?: Record<string, number | string>; cells?: { modes: Record<string, string>; at: Record<string, number | string> }[] }',
  "export interface Data {",
  "  prefix: string;",
  "  layer: string;",
  "  rootSize: number;",
  "  modes: Record<string, { attribute: string; values: (string | boolean)[]; default: string | boolean; toggles: [string | boolean, string][]; selectors: [string | boolean, string][]; sets?: [string | boolean, string[]][]; bind?: Record<string, string> }>;",
  "  brand?: string;",
  "  scopes: Record<string, { attribute: string; value: string; depth: number }>;",
  "  seeds: Record<string, Seed>;",
  "  tokens: Record<string, TokenData>;",
  "  resolved: Record<string, Resolved>;",
  "  ladders: Record<string, { curve: string; labels: number[]; at: Record<string, unknown>; anchor?: number; row?: \"chromatic\" | \"neutral\" }>;",
  "  scales: Record<string, Scale>;",
  "}",
];


/**
 * The derivations module (ADR 0008 decision 6): `export const data` (the data above), the JS forms of only the functions the data uses (core prints them as self-contained source: nothing is imported), and
 * `retheme` (its source is `retheme-source.ts`, printed as it is, reading the module's own `data` and the table of functions printed above it) and `retheme.apply` (its source is `retheme-apply-source.ts`; M1.T4.S10 part 2). Plain ESM, then its `.d.ts`.
 */
export function derivationsModule(model: ThemeModel, core: Core, ctx: PrintContext, block: Block, full: Block = block): { js: string; dts: string } | undefined {
  const made = derivationData(model, core, ctx, block, full);
  const d = model.derivations;
  if (made === undefined || d === undefined) return undefined;
  // a theme whose seeds have no dependent has nothing to retheme: no module
  if (Object.keys(d.resolved).length === 0 && Object.keys(d.scales).length === 0 && !Object.values(d.tokens).some((t) => t.dep.length > 0)) return undefined;
  const all = d.functions.flatMap((f) => f.exports);
  // the module exports what a page can use; the parser and the ladder's lightness stay inside it (retheme's own reading of a seed)
  const names = all.filter((n) => n !== "parseColour" && n !== "ladderLightness");
  const hasTable = (k: string): boolean => {
    const t = model.derivations!.seeds[k]?.token;
    return t != null && ((made.data.tokens as Record<string, { dep: string[] }>)[t]?.dep.length ?? 0) > 0;
  };
  const seedType = (k: string): string => {
    const s = d.seeds[k]!;
    const one = s.unit === undefined && typeof s.value === "string" ? "string" : s.px !== undefined || typeof s.value === "number" ? "number | string" : "string";
    return hasTable(k) ? `${one} | [${one}, ${one}]` : one;
  };
  const seedKeys = Object.keys(d.seeds).sort();
  const js = [
    "// The derivations of this theme (generated by refract: do not edit). It imports nothing, so a stray or missing copy of refract can't break it; load it only where `retheme` is used.",
    `export const data = ${JSON.stringify(made.data)};`,
    ...d.functions.map((f) => `\n${PRINTED_MIN[hashOf(f.source)] ?? f.source}`),
    ...(names.length > 0 ? [`\nexport { ${names.join(", ")} };`] : []),
    `\n// every function above by name: the one place retheme looks them up\nconst functions = { ${all.join(", ")} };`,
    `\n${(PRINTED_MIN[hashOf(RETHEME_SOURCE)] ?? RETHEME_SOURCE).replace(/^function retheme/m, "export function retheme")}`,
    `\n${PRINTED_MIN[hashOf(RETHEME_APPLY_SOURCE)] ?? RETHEME_APPLY_SOURCE}`,
    "",
  ].join("\n");
  const dts = [
    "// The types of derivations.js (generated by refract: do not edit).",
    "export interface Colour { l: number; c: number; h: number; alpha: number }",
    "/** The derivation data: seeds by raw path, every token with where it is declared, resolved colours with their chain and ladder parameters, the ladders and the scales. */",
    ...DATA_TYPES,
    "export declare const data: Data;",
    "/** The seeds of this theme, as the partial raw theme a child theme writes (nested; a dotted key throws): what `retheme` takes. A pair is [the mode's default value, its other value]; one value replaces both. */",
    seedsType(seedKeys, seedType),
    ...names.map((n) => `export declare const ${n}: ${SIGNATURES[n] ?? "(...args: never[]) => unknown"};`),
    "export interface Rethemed { css: string; vars: Record<string, string> }",
    "/** Re-declares seeds at runtime: `seeds` is a partial raw theme, nested as a child theme writes it (a dotted key throws); `css` is one `@layer refract.scopes.runtime` block for the selector (the theme root by default) and must load after `theme.css` (which names the layer), `vars` the live seeds no mode re-declares, for an inline style. A path that is not a seed throws. */",
    "export declare function retheme(seeds: Seeds, options?: { selector?: string }): Rethemed;",
    "export declare namespace retheme {",
    "  /** Writes `retheme(seeds)` into a stylesheet the page adopts: a document is S = `:root`, an element is marked and is S. Returns a function that removes the sheet and the mark; a second `apply` on one target replaces the first. Needs a document (throws in Node). Warns once in development for a seed outside sRGB and for an applied element inside another. */",
    "  function apply(target: Document | Element, seeds: Seeds): () => void;",
    "}",
    "",
  ].join("\n");
  return { js, dts };
}
