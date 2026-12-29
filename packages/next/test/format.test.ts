// The plugin's terminal and overlay print a message exactly as `refract build` does, so a reader who searches for one finds the other.
import { describe, expect, it } from "vitest";
import { formatMessage } from "@refractkit/core/build";
import { formatOne } from "../src/index.js";

const base = { code: "shape.unknown-key", level: "error", path: "colorz", problem: "unknown key in the top level" } as const;
describe("a message reads as core prints it", () => {
  for (const [name, m] of Object.entries({
    plain: base,
    "a file, a line, a column, a theme and a fix": { ...base, file: "theme.ts", line: 3, col: 5, theme: "acme", fix: 'did you mean "colors"?' },
    "the whole theme, with other places": { ...base, path: "", file: "theme.ts", sources: [{ path: "colors.a" }, { path: "", theme: "base" }] },
  }))
    it(name, () => expect(formatOne(m as Parameters<typeof formatOne>[0])).toBe(formatMessage(m as Parameters<typeof formatMessage>[0])));
});
