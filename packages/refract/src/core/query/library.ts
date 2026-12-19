// M1.T5.S10 (step 150): the query library the tools read (ADR 0001 decision 5, ADR 0011 decision 1): tokens with their sources, values per mode
// combination and dependents; the parts of the model; the background layers a part paints on. Data only, over the finished model.
import type { ColourValue } from "../colour/convert.js";
import { parseColour } from "../colour/parse.js";
import type { Cell, Read, Source, ThemeModel } from "../model/types.js";
import { resolve, withRoot } from "./resolve.js";
import type { PartContext, Resolved } from "./resolve.js";

/** One token for a tool: its source, its value per mode combination (`Token.cells`; a token that varies with no mode: one cell of its `computed`), what it reads and what reads it. */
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
 * The background layers under a part's text in a context, inner to outer: its own `backgroundColor`, then each ancestor's (a non-root part sits in its
 * root, Q900), up to and including the first opaque one. Empty when nothing sets one; the last layer is translucent when no opaque one exists.
 */
export function backgroundOf(model: ThemeModel, part: string, context: PartContext = {}): BackgroundLayer[] {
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
  if (take(part, resolve(model, part, ctx).filter((r) => !r.inherited))) return out;
  const anc = ctx.ancestors ?? [];
  for (let i = anc.length - 1; i >= 0; i--) {
    const a = anc[i]!;
    let rs: Resolved[];
    try { rs = resolve(model, a.part, { modes: ctx.modes, width: ctx.width, containers: ctx.containers, env: ctx.env, dir: ctx.dir, axes: a.axes, states: a.states, aria: a.aria, ancestors: anc.slice(0, i) }); } catch { continue; }
    if (take(a.part, rs.filter((r) => !r.inherited))) return out;
  }
  return out;
}
