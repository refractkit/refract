// `readCssVariables` reads a selector list one selector at a time, and takes a `var()` with no fallback over nothing for what CSS takes it for: invalid.
import { describe, expect, it } from "vitest";
import { readCssVariables } from "../src/readers.ts";
import type { ReadEnv } from "../src/index.ts";

const env: ReadEnv = {
  prefix: "x",
  rootSize: 16,
  variableName: (p) => `--x-${p.replace(/\./g, "-")}`,
  kinds: { "colors.ink": "color" },
  modes: { theme: { values: ["light", "dark"], default: "light" }, brand: { values: ["default", "b"], default: "default" } },
};
const ink = (css: string, combo: Record<string, string>): string | undefined =>
  (readCssVariables({ "theme.css": css }, env).value("colors.ink", combo) as { text?: string } | undefined)?.text;

describe("readCssVariables", () => {
  it("reads each selector of a list on its own", () => {
    const css = `:root { --x-colors-ink: #000000; }
[data-x-theme="dark"], [data-x-brand="b"][data-x-theme="dark"] { --x-colors-ink: #ffffff; }`;
    expect(ink(css, { theme: "dark", brand: "default" })).toBe("#ffffff");
    expect(ink(css, { theme: "dark", brand: "b" })).toBe("#ffffff");
    expect(ink(css, { theme: "light", brand: "b" })).toBe("#000000");
  });

  const toggled = (off: string): string => `:root { --x-theme-light: initial; --x-theme-dark: ${off}; --x-colors-ink: var(--x-theme-light, #000000) var(--x-theme-dark, #ffffff); }`;

  it("a toggle that is off is `var(--_,)`: empty", () => {
    expect(ink(toggled("var(--_,)"), { theme: "light" })).toBe("#000000");
  });

  it("without its comma the toggle is invalid, so the other fallback is used too", () => {
    expect(ink(toggled("var(--_)"), { theme: "light" })).toBe("#000000 #ffffff");
  });

  it("reads an on/off selector as Refract writes it", () => {
    const css = `:root { --x-colors-ink: #000000; }
[data-x-theme]:not(:where([data-x-theme="false"])) { --x-colors-ink: #ffffff; }`;
    expect(ink(css, { theme: "dark" })).toBe("#ffffff");
  });

  it("names a token selector it can't read in problems(), and leaves a part's own rules alone", () => {
    const css = `:root { --x-colors-ink: #000000; }
[data-x-theme]:not([data-x-theme="false"]) { --x-colors-ink: #ffffff; }
.x-card:where([data-x-theme="dark"]) { --x-colors-ink: #ffffff; }
:where(.x-card) { --x-colors-ink: #ffffff; }`;
    expect(readCssVariables({ "theme.css": css }, env).problems?.()).toEqual(['the selector [data-x-theme]:not([data-x-theme="false"])']);
  });
});
