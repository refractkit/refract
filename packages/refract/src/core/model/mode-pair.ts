// A group whose children are exactly the values of one mode: a `[light, dark]` pair (or a declared mode's table) written as children by mistake
// (Q1345, Q1353). The colours' `shape.mode-pair` warns on the finished model; `ref.group` and a child theme's `merge.removed-read` give the
// same fix when such a group is what stops the build. Names no domain.

/** One mode with two or more values; `pair`: the scheme mode with two values, written `[light, dark]`. */
export interface ModeSet {
  mode: string;
  v: readonly string[];
  pair: boolean;
}

type ModeLike = { kind?: string; values?: unknown; scheme?: unknown };

/** The mode sets a group's children are matched against: each mode with two or more values, and the implied theme mode's `light`/`dark` when no mode has a scheme. */
export function modeSetsOf(modes: Readonly<Record<string, unknown>> | undefined): ModeSet[] {
  const out: ModeSet[] = [];
  let scheme = false;
  for (const [mode, m] of Object.entries(modes ?? {})) {
    const e = m as ModeLike | null;
    if (e === null || typeof e !== "object") continue;
    if (e.scheme !== undefined) scheme = true;
    const v = Array.isArray(e.values) ? e.values.filter((x): x is string => typeof x === "string") : [];
    if ((e.kind === undefined || e.kind === "values") && v.length > 1) out.push({ mode, v, pair: e.scheme !== undefined && v.length === 2 });
  }
  if (!scheme) out.push({ mode: "theme", v: ["light", "dark"], pair: true });
  return out;
}

/** The mode whose values the children are, exactly; else undefined. */
export const modePairOf = (names: readonly string[], sets: readonly ModeSet[]): ModeSet | undefined =>
  sets.find((s) => names.length === s.v.length && s.v.every((v) => names.includes(v)));

/** The problem's tail and the fix for the group `g` whose children are the values of `s`. */
export function modePairText(g: string, s: ModeSet): { problem: string; fix: string } {
  const [a, b] = s.v;
  const key = g.slice(g.lastIndexOf(".") + 1);
  return {
    problem: `${g} has only the children ${s.v.join(", ")}: they build as separate tokens, not one with a ${b} value`,
    fix: s.pair ? `write ${key}: [<${a}>, <${b}>] (the pair)` : `write ${key}: { value: <${a}>, modes: { ${s.mode}: { ${b}: <${b}> } } }`,
  };
}
