// The `table` ladder curve's lightness as import-free JS text (ADR 0008 decision 6, "one source"; Q839): the generator (`subsystems/colors/ladder.ts`) evaluates this text to place a step, and the derivations module prints it (only when a ladder uses it), so `retheme`
// places every step of a re-seeded palette exactly as the build does. `ladderLightness` is the step's lightness for a seed of lightness `lightness` (0-100) anchored at `anchor`, on the chromatic or the neutral row, as a 0-1 number at four decimals of the 0-100 scale.
export const LADDER_TABLE_SOURCE = `const LADDER_TABLE = { 50: 97.5, 100: 94.5, 200: 89, 300: 82, 400: 73, 500: 64, 600: 55, 700: 47, 800: 39, 900: 31, 950: 23 };
const LADDER_NEUTRAL_END = { 800: 33, 900: 21, 950: 13 };
function tableLightness(label, k, L, T) {
  const Ti = T[label];
  const Tk = T[k];
  if (Ti > Tk) return L > T[50] ? L + ((Ti - Tk) * (100 - L)) / (100 - Tk) : T[50] + ((Ti - T[50]) * (L - T[50])) / (Tk - T[50]);
  return L < T[950] ? L + ((Ti - Tk) * (0 - L)) / (0 - Tk) : L + ((Ti - Tk) * (T[950] - L)) / (T[950] - Tk);
}
function ladderLightness(label, anchor, lightness, neutral) {
  const row = neutral ? Object.assign({}, LADDER_TABLE, LADDER_NEUTRAL_END) : LADDER_TABLE;
  return +(Math.round(tableLightness(label, anchor, lightness, row) * 1e4) / 1e6).toFixed(10);
}`;
/** The share of the seed's chroma the light end of a table ladder keeps (probe `TAPER`); the other labels keep all of it. */
export const TAPER: Readonly<Record<number, number>> = { 50: 0.3, 100: 0.5, 200: 0.75 };
