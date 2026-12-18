// subsystems: token domains and their hooks (ADR 0008). The six that ship, in the order a theme writes them.
import { rawThemeOf } from "../core/grammar/top.js";
import { animation } from "./animation/index.js";
import { borders } from "./borders/index.js";
import { colors } from "./colors/index.js";
import { effects } from "./effects/index.js";
import { layout } from "./layout/index.js";
import { typography } from "./typography/index.js";

export { animation, borders, colors, effects, layout, typography };

export const SUBSYSTEMS = [colors, typography, layout, borders, effects, animation] as const;

// The registry is checked once, in `createBuild` (ADR 0008 decision 5): a duplicate kind, function, generator or CSS property is an error naming both owners.

/** A TS theme's grammar (the `.d.ts` is emitted from it): `"{path}"` is an error naming ref(). */
export const RawTheme = rawThemeOf("ts", SUBSYSTEMS);
/** A JSON theme's grammar (the JSON Schema is emitted from it): reads `"{path}"` as a reference. */
export const RawThemeJson = rawThemeOf("json", SUBSYSTEMS);
