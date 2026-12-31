// The browser floor of the CSS the modules hold, from the CSS adapter's table: each block is read back out of its template literal, and the fonts file is CSS already.
import type { AdapterFloor } from "@refractkit/core/adapter";
import { floorOf } from "@refractkit/css-print";

/** A block as printed: `export const Name = /*#__PURE__*\/ …(`css`);`, the only template literal on such a line's call; the names of a component's instance parts may follow it. */
const BLOCK = /^export const \w+ = \/\*#__PURE__\*\/ \w+(?:<"[\w-]+", \w+>)?\([^`]*`((?:[^`\\]|\\[\s\S])*)`(?:, \{[^`\n]*\})?\);$/gm;

export function styledFloor(files: Readonly<Record<string, string | Uint8Array>>): AdapterFloor | undefined {
  const sheets = Object.entries(files).flatMap(([path, contents]) => {
    if (typeof contents !== "string") return [];
    if (path.endsWith(".css")) return [[path, contents] as const];
    if (!/^styled\/components\.[jt]s$/.test(path)) return [];
    return [[`${path}.css`, [...contents.matchAll(BLOCK)].map((m) => m[1]!.replace(/\\([\\`$])/g, "$1")).join("\n")] as const];
  });
  return floorOf(Object.fromEntries(sheets));
}
