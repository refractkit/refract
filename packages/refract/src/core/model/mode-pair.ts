// A group whose children are exactly the values of one mode: a `[light, dark]` pair (or a declared mode's table) written as children by mistake
// (Q1345, Q1353). The colours' `shape.mode-pair` warns on the finished model; `ref.group` and a child theme's `merge.removed-read` give the
// same fix when such a group is what stops the build. Names no domain. Reads a built registry or a raw `modes` block alike.

/** One mode with two or more values, light-scheme value first; `pair`: the scheme mode with two values, written `[light, dark]`. */
export interface ModeSet {
  mode: string;
  v: readonly string[];
  pair: boolean;
}

type ModeLike = { kind?: string; values?: unknown; scheme?: unknown };

/** The mode sets a group's children are matched against: each mode with two or more values (a raw list form too), and the implied theme mode's `light`/`dark` when no mode has a scheme. */
export function modeSetsOf(modes: Readonly<Record<string, unknown>> | undefined): ModeSet[] {
  const out: ModeSet[] = [];
  let scheme = false;
  for (const [mode, m] of Object.entries(modes ?? {})) {
    const e: ModeLike | null = Array.isArray(m) ? { values: m } : m !== null && typeof m === "object" ? (m as ModeLike) : null;
    if (e === null) continue;
    const sc = e.scheme !== null && typeof e.scheme === "object" ? (e.scheme as Record<string, unknown>) : undefined;
    let v = Array.isArray(e.values) ? e.values.filter((x): x is string => typeof x === "string") : [];
    // a two-value mode named light/dark, or one with a scheme, is the theme mode: its pair is always [light, dark] (ADR 0003)
    const lightDark = v.length === 2 && v.includes("light") && v.includes("dark");
    if (sc || lightDark) scheme = true;
    if (v.length === 2 && (sc || lightDark)) v = [...v].sort((a, b) => Number((sc ? sc[a] : a) === "dark") - Number((sc ? sc[b] : b) === "dark"));
    if ((e.kind === undefined || e.kind === "values") && v.length > 1) out.push({ mode, v, pair: v.length === 2 && (!!sc || lightDark) });
  }
  if (!scheme) out.push({ mode: "theme", v: ["light", "dark"], pair: true });
  return out;
}

/** The mode whose values the children are, exactly (`$` keys left out); else undefined. */
export function modePairOf(names: readonly string[], sets: readonly ModeSet[]): ModeSet | undefined {
  const own = names.filter((n) => !n.startsWith("$"));
  return sets.find((s) => own.length === s.v.length && s.v.every((v) => own.includes(v)));
}

/** What the children are, and the fix, for the group `g` whose children are the values of `s`. */
export function modePairText(g: string, s: ModeSet): { children: string; fix: string } {
  const [a, ...rest] = s.v;
  const key = g.slice(g.lastIndexOf(".") + 1);
  return {
    children: `${s.v.join(", ")} are the ${s.mode} mode's values: ${s.v.length === 2 ? "two" : s.v.length} tokens, not one token with ${s.pair ? `a ${rest[0]} value` : `a value per ${s.mode} value`}`,
    fix: s.pair ? `write ${key}: [<${a}>, <${rest[0]}>] (the pair)` : `write ${key}: { base: <${a}>, modes: { ${s.mode}: { ${rest.map((x) => `${x}: <${x}>`).join(", ")} } } }`,
  };
}
