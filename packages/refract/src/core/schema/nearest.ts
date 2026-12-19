// The typo helpers (step 152): their own module so a reader that only spells a suggestion (the colour parser, `./query`) does not carry the schema builder.
/**
 * Edit distance, restricted Damerau–Levenshtein (optimal string alignment): an insertion, a deletion, a substitution
 * or a swap of two neighbouring characters is one edit; no further edit inside a swapped pair (A0002.5, Q543).
 */
export function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  return d[a.length]![b.length]!;
}
/**
 * The key nearest to `k` (case-insensitive): edit distance 1, or 2 when the candidate has 6 or more characters.
 * `k` itself is not near (an exact match is not a typo).
 */
export function nearest(k: string, keys: readonly string[]): string | undefined {
  let best: string | undefined;
  let bd = 3;
  for (const c of keys) {
    if (c === k) continue;
    const d = editDistance(k.toLowerCase(), c.toLowerCase());
    if ((d <= 1 || (d === 2 && c.length >= 6)) && d < bd) {
      bd = d;
      best = c;
    }
  }
  return best;
}
