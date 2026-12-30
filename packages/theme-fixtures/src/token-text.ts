// Reads the `data` of `derivations.js` as a page would: a token's text in a combination of modes, and the declarations the sheet has for it.
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Combo = Record<string, string | boolean>;

/** The text of a token (its `text` and the modes it is by, `dep`) in one combination; a mode that is not named is at its default. */
export const textAt = (t: R, at: Combo = {}): string => (t["dep"] as string[]).reduce((x: unknown, m) => (typeof x === "string" ? x : ((x as R)[String(at[m] ?? "")] ?? (x as R)[""])), t["text"]) as string;
/** Every text of a token. */
export const textsOf = (t: R): string[] => {
  const walk = (x: unknown): string[] => (typeof x === "string" ? [x] : Object.values(x as R).flatMap(walk));
  return walk(t["text"]);
};
/** The tokens a token's texts read, by path. */
export const refsOf = (data: R, t: R): string[] => {
  const paths = new Map(Object.entries(data["tokens"] as R).map(([p, x]) => [(x as R)["variable"] as string, p]));
  return [...new Set(textsOf(t).flatMap((x) => [...x.matchAll(/var\((--[\w-]+)/g)].flatMap((m) => paths.get(m[1]!) ?? [])))];
};
/** What the sheet declares for a token with some modes fixed: its text, a toggle expression over the other modes it depends on. */
export const declared = (data: R, t: R, at: Combo = {}): string => {
  const go = ([m, ...rest]: string[], cell: Combo): string => {
    if (m === undefined) return textAt(t, cell);
    if (m in at) return go(rest, cell);
    const legs = (data["modes"][m]["toggles"] as [string | boolean, string][]).map(([v, name]) => [name, go(rest, { ...cell, [m]: v })] as const);
    return legs.every(([, x]) => x === legs[0]![1]) ? legs[0]![1] : legs.map(([name, x]) => `var(${name}, ${x})`).join(" ");
  };
  return go(t["dep"] as string[], at);
};
