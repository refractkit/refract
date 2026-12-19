// The derivation data in the shape the derivations module holds (ADR 0008 decision 6, Q261), written from core's neutral data (`model.derivations`): names through `core.variableName`, printed forms as the sheets print
// them (the declarations `tokenBlock` and `scopeBlock` plan, so the data cannot say what the CSS does not), colours spelled as `oklch()`, layer names as the CSS layers. The golden is
// `packages/theme-fixtures/golden/expected/css-only/derivations.json`; part of `selectors` that only `sets` rules need (M1.T5.S7) is not here yet.
import type { Core, PrintContext, ThemeModel } from "@theme-registry/refract/adapter";
import { layerNames } from "./layers.js";
import { scopeBlock } from "./tokens.js";
import type { Block, DeclRecord } from "./tokens.js";

type Json = Record<string, unknown>;

/** The data of the module: `{ prefix, layer, modes, scopes, seeds, tokens, resolved, ladders, scales }` (the golden's `data`), and the names of the functions it uses. */
export function derivationData(model: ThemeModel, core: Core, ctx: PrintContext, block: Block): { data: Json; functions: string[] } | undefined {
  const d = model.derivations;
  if (d === undefined) return undefined;
  const prefix = ctx.prefix;
  const name = (path: string): string => core.variableName(path, { prefix });
  const modes: Json = {};
  for (const [m, info] of Object.entries(model.context.modes).sort((a, b) => a[1].order - b[1].order)) {
    if (info.generated === true) continue;
    modes[m] = {
      attribute: core.modeAttributeName(m, { prefix }),
      values: info.kind === "values" ? [...info.values] : [false, true],
      default: info.kind === "values" ? info.default : false,
      ...(info.kind === "values" && info.bind !== undefined && { bind: Object.fromEntries(Object.entries(info.bind).map(([v, b]) => [v, `(${b.feature}: ${b.value})`])) }),
    };
  }
  const scopes: Json = {};
  const islandDecls = new Map<string, (DeclRecord & { path: string })[]>();
  for (const s of model.scopes ?? []) {
    const island = s.model;
    if (island === undefined || s.changed.length === 0) continue;
    scopes[s.name] = { attribute: core.modeAttributeName("brand", { prefix }), value: s.name, depth: s.depth };
    for (const r of scopeBlock(island, core, prefix, ctx.rootSize).decls) islandDecls.set(r.path, [...(islandDecls.get(r.path) ?? []), r]);
  }
  // the variables a declaration's text reads, back to the tokens they name (toggles are no token)
  const pathOf = new Map(model.tokens.map((t) => [name(t.path), t.path] as const));
  const refsOf = (text: string): string[] => [...new Set([...text.matchAll(/var\((--[A-Za-z0-9_-]+)/g)].flatMap((m) => pathOf.get(m[1]!) ?? []))];

  const tokens: Json = {};
  for (const [path, t] of Object.entries(d.tokens)) {
    const own = block.decls.get(path);
    if (own === undefined) continue; // a token the sheet leaves out (reported by the css adapter)
    const records = [...own, ...(islandDecls.get(path) ?? [])];
    tokens[path] = {
      variable: name(path),
      form: t.form,
      ...(t.seed !== undefined && { seed: t.seed }),
      dep: [...t.dep],
      ...(t.scale !== undefined && { scale: t.scale }),
      decls: records.map((r) => ({
        ...(t.form === "expression" ? { text: r.value, refs: refsOf(r.value) } : { value: r.value }),
        ...(r.mode !== undefined && { mode: r.mode, modeValue: r.modeValue }),
        ...(r.bind === true && { bind: true }),
        ...(r.scope !== undefined && { scope: r.scope }),
      })),
    };
  }
  const resolved: Json = {};
  for (const [path, r] of Object.entries(d.resolved)) {
    const { cells, ...rest } = r;
    resolved[path] = { ...rest, cells: cells.map((c) => ({ ...(c.scope !== undefined && { scope: c.scope }), ...(c.modes !== undefined && { modes: c.modes }), chain: [...c.chain], value: core.spell(c.colour, "oklch") })) };
  }
  return {
    data: { prefix, layer: layerNames(1).find((n) => /^refract\.scopes\.d1$/.test(n))!, modes, scopes, seeds: d.seeds, tokens, resolved, ladders: d.ladders, scales: d.scales },
    functions: d.functions.map((f) => f.name),
  };
}

/** What the module's functions take, for the `.d.ts` (a function's name is what its unit exports, ADR 0008 decision 6). */
const SIGNATURES: Readonly<Record<string, string>> = {
  normalize: "(colour: Colour, seed?: boolean) => Colour",
  ladder: "(seed: Colour, l: number, c: number, h: number) => Colour",
  alpha: "(colour: Colour, opacity: number) => Colour",
  contrast: '(background: Colour, candidates: readonly Colour[], method?: "wcag2" | "apca") => { index: number; best: number; second: number }',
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
  '  | (ResolvedBase & { fn: "ladder"; l?: number; c?: number; h?: number; pin?: true; anchor?: true })',
  '  | (ResolvedBase & { fn: "ladder"; pin: string })',
  "  | (ResolvedBase & { fn: string; args: unknown[] })",
  '  | (ResolvedBase & { fn: "chain"; steps: Step[] });',
  "export interface Seed { token: string | null; value?: string | number; px?: number; unit?: string | null }",
  'export interface Decl { text?: string; refs?: string[]; value?: string; mode?: string; modeValue?: string | boolean; bind?: true; scope?: string }',
  'export interface TokenData { variable: string; form: "seed" | "value" | "expression"; seed?: string; dep: string[]; scale?: string; decls: Decl[] }',
  'export interface Scale { curve: string; base: string; ratio?: string; unit: string | null; px?: number; precision?: number; steps: Record<string, number> }',
  "export interface Data {",
  "  prefix: string;",
  "  layer: string;",
  "  modes: Record<string, { attribute: string; values: (string | boolean)[]; default: string | boolean; bind?: Record<string, string> }>;",
  "  scopes: Record<string, { attribute: string; value: string; depth: number }>;",
  "  seeds: Record<string, Seed>;",
  "  tokens: Record<string, TokenData>;",
  "  resolved: Record<string, Resolved>;",
  "  ladders: Record<string, unknown>;",
  "  scales: Record<string, Scale>;",
  "}",
];

const NOT_YET = "not yet: retheme arrives with step M1.T4.S10 of the 0.2 plan; this module's data and functions are what it will read";

/**
 * The derivations module (ADR 0008 decision 6): `export const data` (the data above), the JS forms of only the functions the data uses (core prints them as self-contained source: nothing is imported), and
 * `retheme` with `retheme.apply`, which throw `not yet` until M1.T4.S10 writes them. Plain ESM, then its `.d.ts`.
 */
export function derivationsModule(model: ThemeModel, core: Core, ctx: PrintContext, block: Block): { js: string; dts: string } | undefined {
  const made = derivationData(model, core, ctx, block);
  const d = model.derivations;
  if (made === undefined || d === undefined) return undefined;
  // a theme whose seeds have no dependent has nothing to retheme: no module
  if (Object.keys(d.resolved).length === 0 && Object.keys(d.scales).length === 0 && !Object.values(d.tokens).some((t) => t.dep.length > 0)) return undefined;
  const names = d.functions.flatMap((f) => f.exports);
  const js = [
    "// The derivations of this theme (generated by refract: do not edit). It imports nothing, so a stray or missing copy of refract can't break it; load it only where `retheme` is used.",
    `export const data = ${JSON.stringify(made.data)};`,
    ...d.functions.map((f) => `\n${f.source}`),
    ...(names.length > 0 ? [`\nexport { ${names.join(", ")} };`] : []),
    `\n/** Re-declares the theme's seeds at runtime: not yet (M1.T4.S10). */\nexport function retheme(seeds, options) {\n  throw new Error(${JSON.stringify(NOT_YET)});\n}\n/** Writes what \`retheme\` returns into a stylesheet: not yet (M1.T4.S10). */\nretheme.apply = function apply(target, seeds, options) {\n  throw new Error(${JSON.stringify(NOT_YET)});\n};`,
    "",
  ].join("\n");
  const dts = [
    "// The types of derivations.js (generated by refract: do not edit).",
    "export interface Colour { l: number; c: number; h: number; alpha: number }",
    "/** The derivation data: seeds by raw path, every token with where it is declared, resolved colours with their chain and ladder parameters, the ladders and the scales. */",
    ...DATA_TYPES,
    "export declare const data: Data;",
    ...names.map((n) => `export declare const ${n}: ${SIGNATURES[n] ?? "(...args: never[]) => unknown"};`),
    "export interface Rethemed { css: string; vars: Record<string, string> }",
    "/** Not yet (M1.T4.S10): throws. */",
    "export declare function retheme(seeds: Record<string, unknown>, options?: { selector?: string }): Rethemed;",
    "export declare namespace retheme {",
    "  /** Not yet (M1.T4.S10): throws. */",
    "  function apply(target: unknown, seeds: Record<string, unknown>, options?: { selector?: string }): void;",
    "}",
    "",
  ].join("\n");
  return { js, dts };
}
