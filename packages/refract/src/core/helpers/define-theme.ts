// `defineTheme` (A0002 decision 2): types a raw theme against the generated types and injects `format`. Plain data in, plain data out.
// One signature, not generic over the literal (so an error lands on the offending key and a theme held in a typed variable passes).
// Its one type parameter is read from `extends` alone: a child theme (`extends` written) is a `RawThemePartial`, a full theme a `RawTheme`.
import type { RawTheme, RawThemeInput, RawThemePartial, RawThemePartialInput } from "../types/index.js";

/** A child theme: a partial body that names its parent. */
type ChildInput = RawThemePartialInput & { extends: NonNullable<RawThemeInput["extends"]> };

/** Types a theme and adds `format: 2` (kept as written when the author wrote one, so the check reports a wrong one). */
export function defineTheme<E extends RawThemeInput["extends"] = undefined>(
  raw: (RawThemeInput | ChildInput) & { extends?: E },
): undefined extends E ? RawTheme : RawThemePartial {
  return { format: 2, ...raw } as never;
}
