// What Figma's own variables export writes (2 January 2027): lengths as bare numbers, strings for font names, numbers of 32 bits, `$root` for a variable with others under it, the mode's name at the root.
import { describe, expect, it } from "vitest";
import { fromDTCG } from "../src/index.ts";
import { shortNumbers } from "../src/values.ts";

const ext = (id: string, type?: string): object => ({ $extensions: { "com.figma.variableId": `VariableID:${id}`, "com.figma.scopes": ["ALL_SCOPES"], ...(type !== undefined && { "com.figma.type": type }) } });
const srgb = (components: number[], alpha = 1): object => ({ colorSpace: "srgb", components, alpha });
const mode = (name: string, accent: number[], md: number): string =>
  JSON.stringify({
    colors: {
      veil: { $type: "color", $value: srgb([0, 0, 0], Math.fround(0.06)), ...ext("1:1") },
      accent: { $root: { $type: "color", $value: srgb(accent.map(Math.fround)), ...ext("1:2") }, hover: { $type: "color", $value: "{colors.accent.$root}", ...ext("1:3") } },
    },
    layout: { spacing: { md: { $type: "number", $value: md, ...ext("1:4") } } },
    typography: { fontFamily: { body: { $type: "string", $value: "Inter", ...ext("1:5", "string") } } },
    effects: { opacity: { disabled: { $type: "number", $value: Math.fround(0.45), ...ext("1:6") } } },
    $extensions: { "com.figma.modeName": name },
  });
const resolver = JSON.stringify({
  version: "2025.10",
  sets: { base: { sources: [{ $ref: "theme/light.tokens.json" }] } },
  modifiers: { theme: { default: "light", contexts: { light: [], dark: [{ $ref: "theme/dark.tokens.json" }] } } },
  resolutionOrder: [{ $ref: "#/sets/base" }, { $ref: "#/modifiers/theme" }],
});

describe("the files of Figma's Export modes", () => {
  it("import as the theme they came from: lengths, a family, an alias of a `$root`, short numbers, a mode", async () => {
    const { raw, messages } = await fromDTCG({ resolver, files: { "theme/light.tokens.json": mode("light", [1, 0, 0], 18), "theme/dark.tokens.json": mode("dark", [0, 0, 1], 16) } });
    const plain = (v: unknown): unknown => (typeof v !== "object" || v === null || Array.isArray(v) ? v : Object.fromEntries(Object.entries(v).flatMap(([k, x]) => (k === "$extensions" ? [] : [[k, plain(x)]]))));
    expect(plain(raw)).toMatchObject({
      colors: { veil: { base: "rgb(0 0 0 / 0.06)" }, accent: { base: "#ff0000", modes: { theme: { dark: "#0000ff" } }, hover: { base: { ref: "colors.accent" } } } },
      layout: { spacing: { md: { base: 18, modes: { theme: { dark: 16 } } } } },
      typography: { fontFamily: { body: { base: "Inter" } } },
      effects: { opacity: { disabled: { base: 0.45 } } },
    });
    expect(messages.filter((m) => m.level !== "note")).toEqual([]);
  });
});

describe("shortNumbers", () => {
  it("gives a 32-bit number its short form, and leaves every other number", () => {
    expect([0.06, 0.1, 0.45, 0.0392, 1.005].map((n) => shortNumbers(Math.fround(n)))).toEqual([0.06, 0.1, 0.45, 0.0392, 1.005]);
    for (const n of [0.1, 1 / 3, 0.5, 0.123456789012, 18, 16777216, -0.25, 0.3331298828125 / 3]) expect(shortNumbers(n)).toBe(n);
  });
});
