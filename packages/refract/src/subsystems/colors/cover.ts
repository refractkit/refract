// The entries of a generated token, from the value it has at each place (a combination of the modes and a width range): as few as say every value under the winner order of `Override` (`pickOverride`).
import { pickOverride } from "../../core/model/pick-override.js";
import type { AtWidth } from "../../core/model/pick-override.js";
import type { Expr, Override } from "../../core/model/types.js";

export type Combo = Readonly<Record<string, string | boolean>>;
/** The value at a place; `text` compares it. Undefined: no value of its own there, and any will do. */
export interface Said {
  readonly value: Expr;
  readonly text: string;
  readonly source: string;
}
export interface Places {
  /** Every combination of the modes, and the lower edge (px) of every width range, ascending from 0. */
  readonly combos: readonly Combo[];
  readonly edges: readonly number[];
  readonly range: AtWidth["range"];
  /** An edge as an `at` writes it: a breakpoint's name, or its px. */
  readonly name: (px: number) => string;
}
type Rows = readonly (readonly (Said | undefined)[])[];

/** Whether a list of entries over `base` gives every place its value. */
export function covers(list: readonly Pick<Override, "condition" | "value">[], base: string, rows: Rows, { combos, edges, range }: Places): boolean {
  const texts = new Map(list.map((o) => [o, JSON.stringify(o.value)] as const));
  return combos.every((c, i) =>
    edges.every((px, s) => {
      const want = rows[i]![s];
      if (want === undefined) return true;
      const o = pickOverride({ overrides: list }, (m) => c[m], { px, range }).override;
      return (o === undefined ? base : texts.get(o)) === want.text;
    }),
  );
}

/**
 * The entries that cover the places. Conditions are taken from the fewest mode keys to all of them; each gets, per width range, the value most of its combinations have when that saves entries, and the rest are said by a
 * condition with more keys, which wins. An on/off mode that is off can't be named: a condition without it speaks for "off". A condition with every key speaks for one combination, so every place ends up with its value.
 */
export function cover(base: string, rows: Rows, places: Places): Override[] {
  const { combos, edges, range, name } = places;
  // a mode that no value depends on is in no condition
  const lines = combos.map((_, i) => rows[i]!.map((x) => x?.text ?? "").join("\n"));
  const others = (c: Combo, m: string): string => JSON.stringify(Object.entries(c).filter(([k]) => k !== m));
  const names = Object.keys(combos[0] ?? {}).filter((m) => {
    const seen = new Map<string, string>();
    return combos.some((c, i) => (seen.has(others(c, m)) ? seen.get(others(c, m)) !== lines[i] : (seen.set(others(c, m), lines[i]!), false)));
  });
  const cells = [...new Map(combos.map((c, i) => [JSON.stringify(names.map((m) => c[m])), { c, row: rows[i]! }] as const)).values()];
  const valuesOf = (m: string): (string | true)[] => [...new Set(combos.map((c) => c[m]!))].filter((v): v is string | true => v !== false);
  const conditions = names.reduce<Record<string, string | true>[]>((list, m) => list.flatMap((c) => [c, ...valuesOf(m).map((v) => ({ ...c, [m]: v }))]), [{}]).sort((a, b) => Object.keys(a).length - Object.keys(b).length);
  const out: (Override & { readonly text: string })[] = [];
  for (const mode of conditions) {
    const mine = cells.filter(({ c }) => names.every((m) => (mode[m] === undefined ? c[m] !== true : c[m] === mode[m])));
    const now = mine.map(({ c }) => edges.map((px) => pickOverride({ overrides: out }, (m) => c[m], { px, range }).override?.text ?? base));
    const plan = edges.map((_, s) => {
      const count = new Map<string, number>();
      for (const { row } of mine) if (row[s]) count.set(row[s].text, (count.get(row[s].text) ?? 0) + 1);
      const [text, n] = [...count].sort((a, b) => b[1] - a[1])[0] ?? [];
      const right = (x: string | undefined): number => mine.filter(({ row }, i) => row[s] !== undefined && row[s].text === (x ?? now[i]![s])).length;
      return { text, all: count.size === 1, use: text !== undefined && n! - right(undefined) >= (count.size === 1 ? 1 : 2), said: mine.find(({ row }) => row[s]?.text === text)?.row[s] };
    });
    // a run of ranges with one value is one entry; one that is right already joins it when every combination has the value there
    const runs: { from: number; to: number; said: Said }[] = [];
    for (let s = 0; s < plan.length; s++) {
      const { text, said } = plan[s]!;
      const from = s;
      const joins = (p: (typeof plan)[number] | undefined): boolean => p !== undefined && p.text === text && (p.use || p.all);
      if (joins(plan[s])) while (joins(plan[s + 1])) s++;
      if (said && plan.slice(from, s + 1).some((p) => p.use)) runs.push({ from, to: s + 1, said });
    }
    // an entry ends where the unbroken row of entries after it does: each of those starts later and so wins (ranges that cross would print once more for what they share)
    const end = (i: number): number => (runs[i + 1]?.from === runs[i]!.to ? end(i + 1) : runs[i]!.to);
    runs.forEach(({ from, said }, i) => {
      const to = end(i);
      const at = { ...(from > 0 && { min: name(edges[from]!) }), ...(to < edges.length && { max: name(edges[to]!) }) };
      out.push({ condition: { ...(Object.keys(mode).length > 0 && { mode }), ...(Object.keys(at).length > 0 && { at }) }, value: said.value, source: said.source, text: said.text });
    });
  }
  return out.map(({ text: _, ...o }) => o);
}
