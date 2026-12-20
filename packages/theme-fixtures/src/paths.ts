import { fileURLToPath } from "node:url";
import { join } from "node:path";

/** Absolute path of the golden fixtures folder. */
export const goldenDir: string = fileURLToPath(new URL("../golden", import.meta.url));

/** Joins path segments onto the golden folder. */
export function golden(...segments: string[]): string {
  return join(goldenDir, ...segments);
}
