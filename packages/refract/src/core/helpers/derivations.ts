// Derivation builders (A0002 decision 6): one per shipped function. They write `{ ref, modifiers }` and nothing else;
// nesting appends to one `modifiers` list. A derivation is not a join part: the join's reference type has no `modifiers`.
import type { AddArg, AdjustArg, AlphaArg, ContrastArg, Derivation, Modifier, MultiplyArg, PowArg, RoundArg, ShiftArg } from "../types/raw-theme.generated.js";
import type { TokenPath } from "../types/token-path.js";

type Source = TokenPath | Derivation;
const derive = (source: Source, modifier: Modifier): Derivation =>
  typeof source === "string" ? { ref: source, modifiers: [modifier] } : { ref: source.ref, modifiers: [...(source.modifiers ?? []), modifier] };

export const alpha = (source: Source, amount: AlphaArg): Derivation => derive(source, { alpha: amount });
export const contrast = (source: Source, candidates: ContrastArg): Derivation => derive(source, { contrast: candidates });
export const adjust = (source: Source, change: AdjustArg): Derivation => derive(source, { adjust: change });
export const shift = (source: Source, points: ShiftArg): Derivation => derive(source, { shift: points });
export const multiply = (source: Source, factor: MultiplyArg): Derivation => derive(source, { multiply: factor });
export const add = (source: Source, operand: AddArg): Derivation => derive(source, { add: operand });
export const pow = (source: Source, exponent: PowArg): Derivation => derive(source, { pow: exponent });
export const round = (source: Source, step: RoundArg): Derivation => derive(source, { round: step });
