// What an island prints, as data (ADR 0003 decision 7, "Brand islands"; Q207; plan M1.T4.S8): the tokens the island's root block re-declares, the mode blocks it copies and its depth. An island is a brand call with its own graph:
// it is compared with the theme here, once, so a printer reads `ThemeModel.scope` and decides nothing. No format is known here: "the text differs" is judged on what a printer is told to print (`print`, the derivation, the value), not on CSS.
import { BRAND_MODE } from "../model/brand-name.js";
import { pickOverride } from "../model/pick-override.js";
import { rangePx } from "../model/range-px.js";
import type { Context, Computed, ScopeCopy, ScopeInfo, ThemeModel, Token } from "../model/types.js";
import type { Core, ValueEntry, WhenValue } from "../output/adapter.js";

type Mode = string | boolean;
type Combo = Readonly<Record<string, Mode>>;
type Said = (t: Token, combo: Combo, px: number) => WhenValue | undefined;
type At = (path: string, modes?: Combo, width?: number) => Computed | undefined;

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** A token as written: its value and its tables. Equal text-wise when these are equal (an alias to another target, a seed, a table cell, a derivation's arguments all show here). */
const written = (t: Token): string => JSON.stringify([t.value, t.overrides.map((o) => [o.condition, o.value])]);

const valuesOf = (context: Context, m: string): readonly Mode[] => {
  const info = context.modes[m];
  return info === undefined ? [] : info.kind === "values" ? info.values : [false, true];
};
const combosOf = (context: Context, modes: readonly string[]): Combo[] => modes.reduce<Combo[]>((acc, m) => acc.flatMap((c) => valuesOf(context, m).map((v) => ({ ...c, [m]: v }))), [{}]);
/** The values of a mode in the order a block list uses: the default first, then the registry's order; an on/off mode is off, then on (the printer's own order). */
export const blockValues = (context: Context, m: string): readonly Mode[] => {
  const info = context.modes[m];
  return info === undefined ? [] : info.kind === "values" ? [info.default, ...info.values.filter((v) => v !== info.default)] : [false, true];
};

/**
 * What an entry prints: the derivation for an expression, the value for a resolved one; a structured value per field (the shadow over a changed colour prints the reference, so the field's resolved value is not what it says).
 * Two entries with the same key print the same text under the same variable names.
 */
function printedKey(e: ValueEntry | WhenValue | undefined): string {
  if (e === undefined) return "";
  const d = e.derivation;
  if (d !== undefined && d.kind === "struct") {
    const layers = (e.value as { value?: readonly Record<string, unknown>[] } | undefined)?.value ?? [];
    return JSON.stringify(d.layers.map((layer, i) => Object.fromEntries(Object.entries(layer).map(([f, x]) => [f, e.fields?.[f] === "expression" ? x : layers[i]?.[f]]))));
  }
  return JSON.stringify(e.print === "expression" && d !== undefined ? d : e.value ?? d);
}

/** What the block of `mode` = `value` prints for the token: the modes the declaration reads besides the block's own (a toggle expression over them) and the entry under each combination of those. */
function blockKey(core: Core, model: ThemeModel, t: Token, mode: string, value: Mode): string {
  const others = (t.dep ?? []).filter((m) => m !== mode);
  const per = combosOf(model.context, others).map((c) => printedKey(core.entryAt(model, t.path, { ...c, [mode]: value })));
  return JSON.stringify([others, per]);
}

export interface IslandInput {
  name: string;
  depth: number;
  deepest: number;
  /** The theme's tokens as written (before the values stage): what "own value or tables differ" compares. */
  parentWritten: readonly Token[];
  /** The theme's finished model and its `at` (the brand-mode entries are in its tokens: the island is compared at the mode's default). */
  parent: { model: ThemeModel; at: At };
  /** The island's own finished model (its graph over the parent and itself) and its `at`. */
  island: { model: ThemeModel; at: At };
  /** The brand mode's default value, when the theme has brand-mode brands. */
  resets?: { mode: string; value: string };
  themeSurface: boolean;
  /** The islands this one is declared inside without extending them. */
  notExtended?: readonly string[];
  /** The names of the islands this one extends, outermost first. */
  insideNames?: readonly string[];
  /** The scope data of the islands this one extends (its `extends` chain), outermost first: an island nested inside one prints what each of them prints, so it is right alone and nested. */
  ancestors?: readonly ScopeInfo[];
  /** The tokens any brand-mode brand changes: the island re-declares them at its own value, so a page brand set outside does not reach it. */
  brandChanged?: readonly string[];
}

/** The scope data of one island. */
export function islandScope(core: Core, input: IslandInput): ScopeInfo {
  const { parent, island } = input;
  const parentOf = new Map(parent.model.tokens.map((t) => [t.path, t] as const));
  const writtenOf = new Map(input.parentWritten.map((t) => [t.path, t] as const));
  const modes = (t: Token | undefined): string[] => (t?.vary ?? []).filter((m) => m !== BRAND_MODE);
  // every width a value of either side starts or ends at: a token can read a changed one at a width only
  const edges = [...new Set([parent, island].flatMap(({ model }) => model.tokens.flatMap((t) => t.overrides.flatMap((o) => (o.condition.at && rangePx(o.condition.at, model.context)) ?? []))))].filter((px) => px < Infinity);
  // 1. changed: the island's own value or tables differ from the theme's, or its value differs under some combination of the modes either side varies by, at some width
  const set = new Set<string>();
  for (const t of island.model.tokens) {
    const p = parentOf.get(t.path);
    const w = writtenOf.get(t.path);
    if (p === undefined || w === undefined || written(w) !== written(t)) {
      set.add(t.path);
      continue;
    }
    const names = [...new Set([...modes(t), ...modes(p)])];
    const differs = (c: Combo, width?: number): boolean => !same(island.at(t.path, c, width), parent.at(t.path, { ...c, [BRAND_MODE]: input.resets?.value ?? "default" }, width));
    if (combosOf(island.model.context, names).some((c) => [undefined, ...edges].some((px) => differs(c, px)))) set.add(t.path);
  }
  // 1b. an island inside another prints what that one prints (Q808), and every token a brand-mode brand changes (Q809), at its own value
  const inIsland = new Set(island.model.tokens.map((t) => t.path));
  for (const a of input.ancestors ?? []) for (const p of a.changed) if (inIsland.has(p)) set.add(p);
  for (const p of input.brandChanged ?? []) if (inIsland.has(p)) set.add(p);
  // 2. what reaches a changed token through `var()` resolves on the element that declares it, so the island's root re-declares it with the parent's text (Q207); transitively
  for (let grew = true; grew; ) {
    grew = false;
    for (const t of island.model.tokens)
      if (!set.has(t.path) && (t.reads ?? []).some((r) => r.by === "reference" && set.has(r.path))) {
        set.add(t.path);
        grew = true;
      }
  }
  const changed = island.model.tokens.filter((t) => set.has(t.path)).map((t) => t.path);
  // 3. the copies: each mode a changed token varies by, per value, the tokens whose text there differs from the main sheet's
  const copies: ScopeCopy[] = [];
  /** What a sheet says at a width for a token under a combination: of its `when` entries that hold, the one with the most modes, then the last; none where a value of a mode beats them. */
  const [theirs, own] = [parent, island].map(({ model }) => {
    const entries = new Map(core.values(model).map((e) => [e.path, e.when.filter((w) => w.condition.kind === "at")] as const));
    return (t: Token, combo: Combo, px: number): WhenValue | undefined => {
      let most = Object.keys(pickOverride(t, (m) => combo[m]).override?.condition.mode ?? {}).length;
      let best: WhenValue | undefined;
      for (const w of entries.get(t.path) ?? []) {
        const { min = 0, max = Infinity } = w.condition;
        const named = Object.entries(w.combo ?? {});
        if (min <= px && px < max && named.length >= most && named.every(([m, v]) => combo[m] === v)) [best, most] = [w, named.length];
      }
      return best;
    };
  }) as [Said, Said];
  /**
   * Whether the main sheet says a width's value for the token in the mode where the island says none (`when`: its own widths and those of what it reads), and another than the island's: the island says its value there, whatever the
   * texts without a width are.
   */
  const covered = (t: Token, p: Token, mode: string, value: Mode): boolean =>
    combosOf(island.model.context, modes(p).filter((m) => m !== mode)).some((c) => {
      const combo: Combo = { ...c, [mode]: value, [BRAND_MODE]: input.resets?.value ?? "default" };
      return edges.some((px) => {
        const wide = theirs(p, combo, px);
        return wide !== undefined && own(t, combo, px) === undefined && printedKey(wide) !== printedKey(core.entryAt(island.model, t.path, Object.fromEntries(Object.entries(combo).filter(([m]) => island.model.context.modes[m] !== undefined))));
      });
    });
  const registry = Object.entries(island.model.context.modes).sort((a, b) => a[1].order - b[1].order).map(([n]) => n);
  for (const mode of registry) {
    if (mode === BRAND_MODE) continue;
    for (const value of blockValues(island.model.context, mode)) {
      const tokens = island.model.tokens
        .filter((t) => {
          const p = parentOf.get(t.path);
          // a mode only the island's token varies by has no block in the main sheet: the island says every value of it
          return set.has(t.path) && (modes(p).includes(mode) ? blockKey(core, island.model, t, mode, value) !== blockKey(core, parent.model, p!, mode, value) || covered(t, p!, mode, value) : modes(t).includes(mode));
        })
        .map((t) => t.path);
      // the copies of the islands it extends: inside them their copy of a mode block wins over the main sheet's, so this island says its own value there too
      const also = (input.ancestors ?? []).flatMap((a) => a.copies.filter((c) => c.mode === mode && c.value === value).flatMap((c) => c.tokens));
      const all = island.model.tokens.filter((t) => set.has(t.path) && (tokens.includes(t.path) || also.includes(t.path))).map((t) => t.path);
      if (all.length > 0) copies.push({ mode, value, tokens: all });
    }
  }
  // the modes a printed declaration reads: the root block's toggle expressions are over all of `dep`, a copy's over `dep` without the block's own mode
  const read = new Set<string>();
  const byPath = new Map(island.model.tokens.map((t) => [t.path, t] as const));
  for (const p of changed) for (const m of byPath.get(p)!.dep ?? []) read.add(m);
  for (const c of copies) for (const p of c.tokens) for (const m of byPath.get(p)!.dep ?? []) if (m !== c.mode) read.add(m);
  return {
    name: input.name,
    depth: input.depth,
    deepest: input.deepest,
    changed,
    copies,
    reads: registry.filter((m) => read.has(m)),
    ...(input.insideNames !== undefined && input.insideNames.length > 0 && { inside: input.insideNames }),
    ...(input.resets !== undefined && { resets: input.resets }),
    ...(input.themeSurface && { themeSurface: true as const }),
    ...(input.notExtended !== undefined && input.notExtended.length > 0 && { notExtended: input.notExtended }),
  };
}
