// Derivation builders (A0002 decision 6): one per shipped function. They write `{ ref, modifiers }` and nothing else;
// nesting appends to one `modifiers` list. A derivation is not a join part: the join's reference type has no `modifiers`.
import type { AddArg, AdjustArg, AlphaArg, ContrastArg, Derivation, Modifier, MultiplyArg, PowArg, RoundArg, ShiftArg } from "../types/raw-theme.generated.js";
import type { TokenPath } from "../types/token-path.js";

type Source = TokenPath | Derivation;
const derive = (source: Source, modifier: Modifier): Derivation =>
  typeof source === "string" ? { ref: source, modifiers: [modifier] } : { ref: source.ref, modifiers: [...(source.modifiers ?? []), modifier] };

export const alpha = (source: Source, amount: AlphaArg): Derivation => derive(source, { alpha: amount });
/** `contrast(source, inks)`; a list of sources (Q1056), `["colors.accent", "colors.accent.hover"]`, judges the pick on every one: the first is the source, the rest are written as `over`. */
export const contrast = (source: Source | readonly [TokenPath, ...TokenPath[]], candidates: ContrastArg): Derivation => {
  if (!Array.isArray(source)) return derive(source as Source, { contrast: candidates });
  const [first, ...rest] = source as readonly TokenPath[];
  if (rest.length === 0) return derive(first!, { contrast: candidates });
  const opts = Array.isArray(candidates) ? { candidates } : candidates;
  const written = (opts as { over?: readonly { ref: TokenPath }[] }).over ?? [];
  return derive(first!, { contrast: { ...opts, over: [...rest.map((ref) => ({ ref })), ...written] } as ContrastArg });
};
export const adjust = (source: Source, change: AdjustArg): Derivation => derive(source, { adjust: change });
export const shift = (source: Source, points: ShiftArg): Derivation => derive(source, { shift: points });
export const multiply = (source: Source, factor: MultiplyArg): Derivation => derive(source, { multiply: factor });
export const add = (source: Source, operand: AddArg): Derivation => derive(source, { add: operand });
export const pow = (source: Source, exponent: PowArg): Derivation => derive(source, { pow: exponent });
export const round = (source: Source, step: RoundArg): Derivation => derive(source, { round: step });
