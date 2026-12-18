// core's naming helper: case and prefix (ADR 0001 §5, ADR 0010 decision 6).
import { kebab } from "./kebab.js";

export { kebab };

/**
 * The variable a token path prints (A0010.6): `--<prefix>-<path>`, each segment in kebab form, the segments joined by `-` (`colors.brand-complement.50` prints `--hm-colors-brand-complement-50`).
 * The one speller: the uniqueness pass reads it, and a printer reuses it.
 */
export const variableName = (path: string, prefix = ""): string => `--${prefix === "" ? "" : `${prefix}-`}${path.split(".").map(kebab).join("-")}`;
