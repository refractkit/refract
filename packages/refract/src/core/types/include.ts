import type { RawThemeInput } from "./raw-theme.generated.js";

/** The domains of a raw theme that hold a `mixins` group (the same list `mergeIncludes` checks; the domain types have open index signatures, so the keys are named, not derived). */
type MixinDomain = "colors" | "typography" | "layout" | "borders" | "effects" | "animation";

/**
 * An include file (`include` of a `themes` entry): components and domain mixins, nothing else. Write it `export default { … } satisfies RawThemeInclude`.
 * Not `RawThemePartial`: that is a child theme and needs `extends`. `format` is optional here (the theme that includes the file carries it).
 */
export type RawThemeInclude = {
  $schema?: string;
  format?: 2;
  components?: RawThemeInput["components"];
} & { [K in MixinDomain]?: { mixins?: NonNullable<NonNullable<RawThemeInput[K]>["mixins"]> } };
