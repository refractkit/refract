// The derivation data in the shape the derivations module holds (ADR 0008 decision 6, Q261), written from core's neutral data (`model.derivations`): names through `core.variableName`, printed forms as the sheets print
// them (the declarations `tokenBlock` and `scopeBlock` plan, so the data cannot say what the CSS does not), colours spelled as `oklch()`, layer names as the CSS layers. The golden is
// `packages/theme-fixtures/golden/expected/css-only/derivations.json`.
import type { Core, DerivationResolved, DerivationScale, DerivationSeed, PrintContext, ThemeModel, Token } from "@refractkit/core/adapter";
import { layerNames } from "./layers.js";
import { hashOf } from "./printed-hash.js";
import { PRINTED_MIN } from "./printed-min.js";
import { RETHEME_APPLY_BRANDS_SOURCE, RETHEME_APPLY_SOURCE } from "./retheme-apply-source.js";
import { RETHEME_BRANDS_SOURCE, RETHEME_SOURCE } from "./retheme-source.js";
import { modeSelector, scopeBlock, tokenBlock, varNames } from "./tokens.js";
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

/** A printed expression at the default brand: a leg run `var(--p-brand-default, X) var(--p-brand-a, Y) …` is X (the other legs are the brands', which `retheme` does not print). `toggles` are the brands' toggle names. */
function atDefaultBrand(text: string, toggles: readonly string[]): string {
  const open = (at: number): { inner: string; end: number } | undefined => {
    const name = toggles.find((n) => text.startsWith(`var(${n}, `, at));
    if (name === undefined) return undefined;
    const from = at + name.length + 6;
    let depth = 1, i = from;
    for (; i < text.length && depth > 0; i++) depth += text[i] === "(" ? 1 : text[i] === ")" ? -1 : 0;
    return { inner: text.slice(from, i - 1), end: i };
  };
  let out = "";
  for (let i = 0; i < text.length; ) {
    const first = open(i);
    if (first === undefined) {
      out += text[i++];
      continue;
    }
    // the whole run of legs: the first is the default brand's (the registry puts the default first)
    out += atDefaultBrand(first.inner, toggles);
    i = first.end;
    for (let next = text[i] === " " ? open(i + 1) : undefined; next !== undefined; next = text[i] === " " ? open(i + 1) : undefined) i = next.end;
  }
  return out;
}
const brandToggles = (model: ThemeModel, core: Core, prefix: string, generated: ReadonlySet<string>): string[] => [...generated].flatMap((m) => ((model.context.modes[m] as { values?: readonly string[] }).values ?? []).map((v) => core.toggleName(m, v, { prefix })));

/** A step no function can compute again: a ladder step pinned to a plain colour, or a chain with an argument the data cannot hold. Its printed value is data; any other derived value follows from the seeds. */
const isFixed = (r: DerivationResolved): boolean => ("pin" in r && typeof r.pin === "string") || ("steps" in r ? r.steps : "args" in r ? [r] : []).some((s) => s.args.includes(null));
/** A live colour's printed text: an expression the browser computes. */
const LIVE = /^(?:oklch\(from |var\()/;

/**
 * What each brand-mode brand changes in the data, so `retheme` can work inside it: an entry replaces the theme's entry of the same key, and only what differs is held. A brand's seeds and what its tokens point at are data; a colour or a step that
 * follows from them is not (`retheme` computes it), so a brand that only moves a seed costs that seed. Read off the brand's own model (`Derivations.brands`), printed as a theme of its own.
 */
function brandsData(model: ThemeModel, core: Core, ctx: PrintContext, full: Block, refsOf: (text: string) => string[], generated: ReadonlySet<string>): Json {
  const d = model.derivations!;
  const out: Json = {};
  const info = [...generated].map((m) => model.context.modes[m]!)[0];
  const toggles = brandToggles(model, core, ctx.prefix, generated);
  const selectors = info?.kind === "values" ? info.selectors : undefined;
  const seedKeyOf = new Map(Object.entries(d.seeds).flatMap(([k, s]) => (s.token === null ? [] : [[s.token, k] as const])));
  for (const [name, own] of Object.entries(d.brands ?? {})) {
    const b = own.derivations!;
    const block = tokenBlock(own, core, ctx.prefix, ctx.rootSize, { untrimmed: true });
    const tokenOf = new Map(own.tokens.map((t) => [t.path, t] as const));
    // a seed keeps the key the theme gives it, whichever form the brand writes it in
    const keyOf = new Map(Object.entries(b.seeds).map(([k, s]) => [k, (s.token !== null && seedKeyOf.get(s.token)) || k] as const));
    const seeds: Json = {};
    const tokens: Json = {};
    const resolved: Json = {};
    for (const [path, t] of Object.entries(b.tokens)) {
      const root = d.tokens[path];
      const was = full.decls.get(path)?.filter((x) => x.mode === undefined || !generated.has(x.mode));
      const now = block.decls.get(path);
      if (root === undefined || was === undefined || now === undefined) continue;
      const rootText = brandText(was, (text) => atDefaultBrand(text, toggles));
      const text = brandText(now, (x) => x);
      // each mode value either side prints a declaration for; a missing one is the base's text (the sheet leaves a block's declaration out where no value of the mode changes it)
      const cells = [...new Set([...rootText.keys(), ...text.keys()])];
      const at = (m: Map<string, string>, k: string): string => m.get(k) ?? m.get("")!;
      const r = b.resolved[path];
      const seed = t.seed === undefined ? undefined : keyOf.get(t.seed)!;
      const colour = tokenOf.get(path)!.kind === "color";
      const follows = r !== undefined ? !isFixed(r) && ![...text.values(), ...rootText.values()].some((x) => LIVE.test(x)) : t.scale !== undefined && t.form !== "expression" ? true : seed !== undefined && !colour && cells.length === 1;
      const sameText = follows ? true : cells.every((k) => at(text, k) === at(rootText, k));
      const dep = t.dep.filter((m) => !generated.has(m));
      const rootDep = root.dep.filter((m) => !generated.has(m));
      // the modes whose blocks must hold the token when a seed moves: the ones it varies by with no declaration in the sheet, and, for a value (an expression's text stays), the ones the sheet declares it for
      const printed = new Set(was.flatMap((x) => (x.mode === undefined || x.bind === true ? [] : [x.mode])));
      const vary = Object.keys(model.context.modes).filter((m) => !generated.has(m) && !dep.includes(m) && (printed.has(m) ? t.form !== "expression" : (tokenOf.get(path)!.vary ?? []).includes(m)));
      const rootVary = (model.tokens.find((x) => x.path === path)!.vary ?? []).filter((m) => !generated.has(m) && !root.dep.includes(m) && !printed.has(m));
      const pins = pinCells(path, t.scale, b.scales, ctx.rootSize);
      const same = JSON.stringify([t.form, seed, dep, vary, t.scale, pins]) === JSON.stringify([root.form, root.seed, rootDep, rootVary, root.scale, pinCells(path, root.scale, d.scales, ctx.rootSize)]);
      if (!same || !sameText)
        tokens[path] = {
          form: t.form,
          ...(seed !== undefined && { seed }),
          ...(dep.join() !== rootDep.join() && { dep }),
          ...(vary.length > 0 && { vary }),
          ...(t.scale !== undefined && { scale: t.scale }),
          ...pins,
          decls: cells
            .filter((k) => k === "" || at(text, k) !== at(text, ""))
            .map((k) => {
              const [mode, value] = k === "" ? [] : (JSON.parse(k) as [string, string | boolean]);
              const x = at(text, k);
              return { ...(t.form === "expression" ? { text: x, refs: refsOf(x) } : { value: x }), ...(mode !== undefined && { mode, modeValue: value }) };
            }),
        };
      const rr = d.resolved[path];
      const strip = (x: DerivationResolved | undefined): Json | undefined => {
        if (x === undefined) return undefined;
        const { cells: list, ...rest } = x;
        const plain = list.flatMap((c) => {
          if (c.scope !== undefined) return [];
          const brandIn = Object.keys(c.modes ?? {}).find((m) => generated.has(m));
          if (brandIn !== undefined && c.modes![brandIn] !== (model.context.modes[brandIn] as { default?: string }).default) return [];
          const modes = Object.fromEntries(Object.entries(c.modes ?? {}).filter(([m]) => m !== brandIn));
          return [{ ...(Object.keys(modes).length > 0 && { modes }), chain: [...c.chain], ...(isFixed(x) && { value: core.spell(c.colour, "oklch") }) }];
        });
        return { ...rest, cells: plain };
      };
      const [nowR, wasR] = [strip(r), strip(rr)];
      if (JSON.stringify(nowR) !== JSON.stringify(wasR)) resolved[path] = nowR ?? null;
    }
    for (const [k, s] of Object.entries(b.seeds)) {
      const key = keyOf.get(k)!;
      const was = d.seeds[key];
      const t = s.token === null ? undefined : tokenOf.get(s.token);
      if (s.token !== null && d.tokens[s.token] === undefined) continue;
      const root = model.tokens.find((x) => x.path === s.token);
      const pair = pairOf(t, root);
      const isColour = s.unit === undefined;
      if (was === undefined || pair !== pairOf(root, root) || (isColour ? was.unit !== undefined : JSON.stringify(s) !== JSON.stringify(was))) seeds[key] = { ...s, ...(pair !== undefined && { pair }) };
    }
    const ladders = Object.fromEntries(Object.entries(b.ladders).flatMap(([p, l]) => (l.anchor === d.ladders[p]?.anchor && l.row === d.ladders[p]?.row ? [] : [[p, { ...(l.anchor !== undefined && { anchor: l.anchor }), ...(l.row !== undefined && { row: l.row }) }]])));
    const scaleOf = ({ at: _at, cells: _cells, ...x }: DerivationScale): Json => ({ ...x, base: keyOf.get(x.base) ?? x.base });
    const scales = Object.fromEntries(Object.entries(b.scales).flatMap(([p, x]) => (d.scales[p] !== undefined && JSON.stringify(scaleOf(x)) === JSON.stringify(scaleOf(d.scales[p]!)) ? [] : [[p, scaleOf(x)]])));
    const selector = selectors?.[name];
    out[name] = Object.fromEntries(Object.entries({ selector, seeds, tokens, resolved, ladders, scales }).filter(([, v]) => v !== undefined && (typeof v === "string" || Object.keys(v).length > 0)));
  }
  return out;
}
const inModes = (t: Token, pair: boolean): boolean => t.overrides.some((o) => o.condition.mode !== undefined && !o.source.startsWith("brands.") && (o.source === t.rawPath) === pair);
/** Whether a seed's second value is a pair's: one value in a brand takes the pair's place, over the theme's table when it has one. A pair's source is the token's own; a table's entry has its own. */
const pairOf = (t: Token | undefined, root: Token | undefined): true | "table" | undefined => (t === undefined || !inModes(t, true) ? undefined : root !== undefined && inModes(root, false) ? "table" : true);
/** The theme's seeds, a pair marked: only a theme with brands needs the mark. */
const markPairs = (model: ThemeModel): Json => {
  const at = new Map(model.tokens.map((t) => [t.path, t] as const));
  return Object.fromEntries(
    Object.entries(model.derivations!.seeds).map(([k, s]) => {
      const pair = s.token === null ? undefined : pairOf(at.get(s.token), at.get(s.token));
      return [k, pair === undefined ? s : { ...s, pair }];
    }),
  );
};
/** A token's declarations by mode value (`""` the root's): the media-bound ones repeat a value's own. */
const brandText = (decls: readonly DeclRecord[], read: (text: string) => string): Map<string, string> =>
  new Map(decls.filter((x) => x.bind !== true && x.scope === undefined).map((x) => [x.mode === undefined ? "" : JSON.stringify([x.mode, x.modeValue]), read(x.value)] as const));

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
  const toggles = brandToggles(model, core, prefix, generated);
  const printed = (text: string): string => atDefaultBrand(text, toggles);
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
  const extra = (path: string, decls: readonly DeclRecord[]): string[] => (tokenModes.get(path) ?? []).filter((m) => !d.tokens[path]!.dep.includes(m) && !decls.some((r) => r.mode === m && r.scope === undefined && r.bind !== true));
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
        ...(t.form === "expression" ? { text: printed(r.value), refs: refsOf(printed(r.value)) } : { value: printed(r.value) }),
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
    data: { prefix, layer: layerNames(1).find((n) => /^refract\.scopes\.runtime$/.test(n))!, rootSize: ctx.rootSize, modes, ...(brand !== undefined && { brand, brands: brandsData(model, core, ctx, full, refsOf, generated) }), scopes, seeds: brand !== undefined ? markPairs(model) : d.seeds, tokens, resolved, ladders: d.ladders, scales: d.scales },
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

/** What the module's functions take, for the `.d.ts` (a function's name is what its unit exports). */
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
const DATA_TYPES = (brands: boolean): readonly string[] => [
  "export interface Cell { scope?: string; modes?: Record<string, string | boolean>; chain: string[]; value: string }",
  "export interface Step { fn: string; args: unknown[] }",
  "interface ResolvedBase { source: string; cells: Cell[] }",
  "export type Resolved =",
  '  | (ResolvedBase & { fn: "ladder"; label?: number; l?: number; c?: number; h?: number; pin?: true; anchor?: true })',
  '  | (ResolvedBase & { fn: "ladder"; pin: string })',
  "  | (ResolvedBase & { fn: string; args: unknown[] })",
  '  | (ResolvedBase & { fn: "chain"; steps: Step[] });',
  `export interface Seed { token: string | null; value?: string | number; px?: number; unit?: string | null; live?: true${brands ? '; pair?: true | "table"' : ""} }`,
  'export interface Decl { text?: string; refs?: string[]; value?: string; mode?: string; modeValue?: string | boolean; bind?: true; scope?: string }',
  "/** `off`: the sheet leaves this token out (tokens: used). retheme works it out and never writes it. */",
  'export interface TokenData { variable: string; form: "seed" | "value" | "expression"; seed?: string; dep: string[]; vary?: string[]; scale?: string; cells?: { modes?: Record<string, string>; v?: string }[]; off?: true; brand?: true; decls: Decl[] }',
  'export interface Scale { curve: string; base: string; ratio?: string; unit: string | null; px?: number; precision?: number; steps: Record<string, number>; at?: Record<string, number | string>; cells?: { modes: Record<string, string>; at: Record<string, number | string> }[] }',
  ...(brands
    ? [
        "/** What a brand changes: an entry replaces the theme's of the same key (null: the brand does not derive that colour); a value that follows from the brand's seeds is not held. */",
        "export interface BrandData { selector?: string; seeds?: Record<string, Seed>; tokens?: Record<string, Partial<TokenData>>; resolved?: Record<string, { fn: string; source: string; cells: (Omit<Cell, \"value\"> & { value?: string })[] } | null>; ladders?: Record<string, { anchor?: number; row?: \"chromatic\" | \"neutral\" }>; scales?: Record<string, Scale> }",
      ]
    : []),
  "export interface Data {",
  "  prefix: string;",
  "  layer: string;",
  "  rootSize: number;",
  "  modes: Record<string, { attribute: string; values: (string | boolean)[]; default: string | boolean; toggles: [string | boolean, string][]; selectors: [string | boolean, string][]; sets?: [string | boolean, string[]][]; bind?: Record<string, string> }>;",
  "  brand?: string;",
  ...(brands ? ["  brands: Record<string, BrandData>;"] : []),
  "  scopes: Record<string, { attribute: string; value: string; depth: number }>;",
  "  seeds: Record<string, Seed>;",
  "  tokens: Record<string, TokenData>;",
  "  resolved: Record<string, Resolved>;",
  "  ladders: Record<string, { curve: string; labels: number[]; at: Record<string, unknown>; anchor?: number; row?: \"chromatic\" | \"neutral\" }>;",
  "  scales: Record<string, Scale>;",
  "}",
];


/**
 * The derivations module: `export const data` (the data above), the JS forms of only the functions the data uses (core prints them as self-contained source: nothing is imported), and
 * `retheme` (its source is `retheme-source.ts`, printed as it is, reading the module's own `data` and the table of functions printed above it) and `retheme.apply` (its source is `retheme-apply-source.ts`; part 2). Plain ESM, then its `.d.ts`.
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
    const t = seedOf(k).token;
    return t != null && ((made.data.tokens as Record<string, { dep: string[] }>)[t]?.dep.length ?? 0) > 0;
  };
  const seedType = (k: string): string => {
    const s = seedOf(k);
    const one = s.unit === undefined && typeof s.value === "string" ? "string" : s.px !== undefined || typeof s.value === "number" ? "number | string" : "string";
    return hasTable(k) ? `${one} | [${one}, ${one}]` : one;
  };
  const brandData = (made.data.brands ?? {}) as Record<string, { seeds?: Readonly<Record<string, DerivationSeed>> }>;
  const brands = Object.keys(brandData);
  // a token that is a seed in a brand only (the theme points it at another) is a path the call takes with that brand
  const seedOf = (k: string): DerivationSeed => d.seeds[k] ?? brands.map((b) => brandData[b]!.seeds?.[k]).find((x) => x !== undefined)!;
  const seedKeys = [...new Set([...Object.keys(d.seeds), ...brands.flatMap((b) => Object.keys(brandData[b]!.seeds ?? {}))])].sort();
  const [code, apply] = brands.length > 0 ? [RETHEME_BRANDS_SOURCE, RETHEME_APPLY_BRANDS_SOURCE] : [RETHEME_SOURCE, RETHEME_APPLY_SOURCE];
  const js = [
    "// The derivations of this theme (generated by refract: do not edit). It imports nothing, so a stray or missing copy of refract can't break it; load it only where `retheme` is used.",
    `export const data = ${JSON.stringify(made.data)};`,
    ...d.functions.map((f) => `\n${PRINTED_MIN[hashOf(f.source)] ?? f.source}`),
    ...(names.length > 0 ? [`\nexport { ${names.join(", ")} };`] : []),
    `\n// every function above by name: the one place retheme looks them up\nconst functions = { ${all.join(", ")} };`,
    `\n${(PRINTED_MIN[hashOf(code)] ?? code).replace(/^function retheme/m, "export function retheme")}`,
    `\n${PRINTED_MIN[hashOf(apply)] ?? apply}`,
    "",
  ].join("\n");
  const dts = [
    "// The types of derivations.js (generated by refract: do not edit).",
    "export interface Colour { l: number; c: number; h: number; alpha: number }",
    "/** The derivation data: seeds by raw path, every token with where it is declared, resolved colours with their chain and ladder parameters, the ladders and the scales. */",
    ...DATA_TYPES(brands.length > 0),
    "export declare const data: Data;",
    "/** The seeds of this theme, as the partial raw theme a child theme writes (nested; a dotted key throws): what `retheme` takes. A pair is [the mode's default value, its other value]; one value replaces both. */",
    seedsType(seedKeys, seedType),
    ...names.map((n) => `export declare const ${n}: ${SIGNATURES[n] ?? "(...args: never[]) => unknown"};`),
    "export interface Rethemed { css: string; vars: Record<string, string> }",
    "/** Re-declares seeds at runtime: `seeds` is a partial raw theme, nested as a child theme writes it (a dotted key throws); `css` is one `@layer refract.scopes.runtime` block for the selector (the theme root by default) and must load after `theme.css` (which names the layer), `vars` the live seeds no mode re-declares, for an inline style. A path that is not a seed throws. */",
    ...(brands.length > 0
      ? [
          `export type Brand = ${brands.map((b) => JSON.stringify(b)).join(" | ")};`,
          "/** With `brand`, the rules hold on an element with that brand's attribute and below it, inside `selector`, and every token reads what a build gives with the same seeds written in the brand; other brands and the page outside stay as they are. */",
        ]
      : []),
    `export declare function retheme(seeds: Seeds, options?: { selector?: string${brands.length > 0 ? "; brand?: Brand" : ""} }): Rethemed;`,
    "export declare namespace retheme {",
    "  /** Writes `retheme(seeds)` into a stylesheet the page adopts: a document is S = `:root`, an element is marked and is S. Returns a function that removes the sheet and the mark; a second `apply` on one target replaces the first. Needs a document (throws in Node). Warns once in development for a seed outside sRGB and for an applied element inside another. */",
    ...(brands.length > 0 ? ["  /** With `brand`: a sheet for that brand, beside the target's sheet without one and its sheets for other brands. */"] : []),
    `  function apply(target: Document | Element, seeds: Seeds${brands.length > 0 ? ", options?: { brand?: Brand }" : ""}): () => void;`,
    "}",
    "",
  ].join("\n");
  return { js, dts };
}
