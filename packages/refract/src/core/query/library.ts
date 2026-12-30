// M1.T5.S10 (step 150): the query library the tools read (ADR 0001 decision 5, ADR 0011 decision 1): tokens with their sources, values per mode
// combination and dependents; the parts of the model; the background layers a part paints on. Data only, over the finished model.
import type { ColourValue } from "../colour/convert.js";
import { parseColour } from "../colour/parse.js";
import { formatHex } from "../colour/hex.js";
import { valueAt, valuesOf } from "../build/readers.js";
import type { ValuesQuery } from "../subsystem.js";
import type { Cell, Read, Source, ThemeModel } from "../model/types.js";
import { resolve, withRoot } from "./resolve.js";
import type { PartContext, Resolved, TokenReader } from "./resolve.js";

/** One token for a tool: its source, its value per mode combination (`Token.cells`; a token that varies with no mode: one cell of its `computed`), what it reads and what reads it. @experimental Experimental after the 0.2 freeze: a 0.2.x patch may change it, with a changelog note. */
export interface TokenInfo {
  readonly path: string;
  readonly kind: string;
  readonly source?: Source;
  readonly cells: readonly Cell[];
  readonly reads: readonly Read[];
  readonly dependents: readonly string[];
}

/** The tokens that read `path` directly (by value or by reference), in model order. */
export const dependents = (model: ThemeModel, path: string): string[] => model.tokens.filter((t) => (t.reads ?? []).some((r) => r.path === path)).map((t) => t.path);

/** A token for a tool, or undefined when the model has none at `path`. */
export function tokenInfo(model: ThemeModel, path: string): TokenInfo | undefined {
  const t = model.tokens.find((x) => x.path === path);
  if (t === undefined) return undefined;
  return { path, kind: t.kind, ...(t.source !== undefined && { source: t.source }), cells: t.cells ?? (t.computed !== undefined ? [{ modes: {}, computed: t.computed }] : []), reads: t.reads ?? [], dependents: dependents(model, path) };
}

/** Every part of the model, qualified (`button.root`), in rule order. */
export const parts = (model: ThemeModel): string[] =>
  [...new Set(model.rules.filter((r) => r.owner.kind === "part").map((r) => `${r.owner.path.slice("components.".length)}.${r.part ?? "root"}`))];

/** A winner's colour: a resolved colour, or a literal colour string (`"#767676"`); undefined for anything else (`currentColor`, a keyword, unresolved). */
export function colourOf(r: Resolved | undefined): ColourValue | undefined {
  const v = r?.value as { kind: string; value?: unknown; text?: unknown } | undefined;
  if (v === undefined || v.kind === "unresolved") return undefined;
  if (v.kind === "color" && typeof v.value === "object" && v.value !== null) return v.value as ColourValue;
  const text = typeof v.value === "string" ? v.value : typeof v.text === "string" ? v.text : undefined;
  if (text === undefined) return undefined;
  const p = parseColour(text);
  return p.kind === "colour" ? p.colour : undefined;
}

/** One layer a part paints on: the part that sets it and its `backgroundColor` winner; `image` when that part also sets a `backgroundImage`. */
export interface BackgroundLayer { readonly part: string; readonly winner: Resolved; readonly image?: true }
/**
 * The background layers under a part's text in a context, inner to outer: its own `backgroundColor`, then each ancestor's (a non-root part sits in its root), up to and including the first opaque one. Empty when nothing sets one; the last layer is translucent when no opaque one exists.
 */
export function backgroundOf(model: ThemeModel, part: string, context: PartContext = {}, tok?: TokenReader): BackgroundLayer[] {
  const ctx = withRoot(part, context);
  const out: BackgroundLayer[] = [];
  const take = (q: string, rs: Resolved[]): boolean => {
    const w = rs.find((r) => r.property === "backgroundColor");
    const image = rs.some((r) => r.property === "backgroundImage" && (r.value as { value?: unknown }).value !== "none");
    if (w === undefined && !image) return false;
    if (w !== undefined) out.push({ part: q, winner: w, ...(image && { image: true as const }) });
    else out.push({ part: q, winner: { property: "backgroundColor", value: { kind: "unresolved", expr: { kind: "literal", value: { kind: "string", value: "transparent" } } as never }, source: "" as never }, image: true });
    return image || (colourOf(w)?.alpha ?? 0) >= 1;
  };
  if (take(part, resolve(model, part, ctx, tok).filter((r) => !r.inherited))) return out;
  const anc = ctx.ancestors ?? [];
  for (let i = anc.length - 1; i >= 0; i--) {
    const a = anc[i]!;
    let rs: Resolved[];
    try { rs = resolve(model, a.part, { modes: ctx.modes, width: ctx.width, containers: ctx.containers, env: ctx.env, dir: ctx.dir, axes: a.axes, states: a.states, aria: a.aria, ancestors: anc.slice(0, i) }, tok); } catch { continue; }
    if (take(a.part, rs.filter((r) => !r.inherited))) return out;
  }
  return out;
}

/**
 * A token's value under every combination of the modes it varies by (`Token.vary`: its own tables and what it reads, brand-mode brands included), in registry order, each mode's values as the registry lists them
 * (an on/off mode: off, on). A token that varies by none has one cell with `{}`. Unlike `Token.cells` (the modes its own declaration depends on), a token that only reads a varying one has its cells here.
 */
export function tokenCells(model: ThemeModel, path: string): Cell[] {
  let combos: Record<string, string | boolean>[] = [{}];
  for (const m of model.tokens.find((x) => x.path === path)?.vary ?? []) {
    const info = model.context.modes[m];
    combos = combos.flatMap((c) => (info?.kind === "values" ? info.values : [false, true]).map((v) => ({ ...c, [m]: v })));
  }
  return combos.map((modes) => ({ modes, computed: valueAt(model, path, modes) }));
}

/** One cell of a colour token where the build lowered a colour into sRGB, itself or at a source it reads. */
export interface MappedToken {
  readonly path: string;
  /** The cell: each mode the token varies by at its value there (`{}` at the defaults; a brand-mode brand's cell has `brand`). */
  readonly when: Readonly<Record<string, string | boolean>>;
  /** The mapped colour, `#rrggbb` (`#rrggbbaa` when translucent). */
  readonly value: string;
  /** The tokens in the chain where the map happened: the token itself first when it was mapped, then what it reads, transitively. */
  readonly sources: readonly string[];
}

/**
 * The colour cells that carry a mapping into sRGB: a cell is listed when the map happened at the token's own value or at a source it reads, in the same cell. The tokens are the set
 * the colours' `value.mapped-count` note counts. A brand-mode brand's cells (`when.brand`) are those the brand adds to the theme's, as its note counts them. Empty for a model with no values stage.
 */
export function mappedTokens(model: ThemeModel): MappedToken[] {
  const v = valuesOf(model);
  if (!v) return [];
  const out: MappedToken[] = [];
  // a token's chain: itself, then what it reads, transitively (a source's modes are among the token's own: `vary` is over what it reads)
  const reads = new Map(model.tokens.map((t) => [t.path, t.reads ?? []] as const));
  const run = (q: ValuesQuery, brand?: string): void => {
    // a brand reports what it adds to the theme (the note's rule)
    const want = brand ?? "default";
    const made = brand ? q.cells.filter((c) => !q.theme?.mapped.has(c.token)) : q.cells;
    for (const t of model.tokens) {
      if (t.computed?.kind !== "color") continue;
      const chain = [t.path];
      for (const p of chain) for (const r of reads.get(p) ?? []) if (!chain.includes(r.path)) chain.push(r.path);
      for (const cell of tokenCells(model, t.path)) {
        const { brand: b, ...when } = cell.modes;
        const sources = chain.filter((p) => made.some((c) => c.token === p && Object.keys(c.modes).every((k) => cell.modes[k] === c.modes[k])));
        const hex = (cell.computed as { value?: never } | undefined)?.value;
        if (sources[0] && hex && (b ?? "default") === want) out.push({ path: t.path, when: brand ? { brand, ...when } : when, value: formatHex(hex), sources });
      }
    }
  };
  run(v);
  for (const name in v.brands) run(v.brands[name]!, name);
  return out;
}
