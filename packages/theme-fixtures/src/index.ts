import { fileURLToPath } from "node:url";
import { join } from "node:path";

/** Absolute path of the golden fixtures folder. */
export const goldenDir: string = fileURLToPath(new URL("../golden", import.meta.url));

/** Joins path segments onto the golden folder. */
export function golden(...segments: string[]): string {
  return join(goldenDir, ...segments);
}

/** The two expected manifest packages: the full build and the CSS-only build. */
export const GOLDEN_VARIANTS = ["full", "css-only"] as const;
export * from "./compare/index.ts";
export * from "./padding-sets.ts";
export { validate as validateSchema } from "./schema-check.ts";
