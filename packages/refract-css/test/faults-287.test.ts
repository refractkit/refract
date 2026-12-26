// S55 (step 287) items 1, 2 and 4: filter words wrap a variable, a list in a declaration prints its layers, `{ literal }` in a rem slot prints as written.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const sheet = async (theme: R): Promise<{ file: string; messages: { code: string; level: string }[] }> => {
  const r = await build({ format: 2, ...theme } as never, { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } });
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return { file: r.outputs["css"]!["theme.css"] as string, messages: r.messages };
};

describe("item 1: a filter word wraps the variable", () => {
  it("blur-md, backdrop-blur-md and drop-shadow-md print their function", async () => {
    const { file } = await sheet({
      colors: { ink: "#111111" },
      effects: { blur: { md: "8px" }, shadow: { md: { offsetY: 2, blur: 4, color: { ref: "colors.ink" } } } },
      components: { a: { apply: "blur-md backdrop-blur-md" }, b: { apply: "drop-shadow-md" } },
    });
    expect(file).toContain("filter: blur(var(--df-blur-md));");
    expect(file).toContain("backdrop-filter: blur(var(--df-blur-md));");
    expect(file).toContain("filter: drop-shadow(var(--df-shadow-md));");
    expect(file).not.toMatch(/filter: var\(/);
  });
  it("a negative of a token is still the calc join", async () => {
    const { file } = await sheet({ layout: { spacing: { md: 8 } }, components: { a: { apply: "-mt-md" } } });
    expect(file).toContain("margin-top: calc(-1 * var(--df-spacing-md));");
  });
});

describe("item 2: a list in a declaration prints, comma-joined", () => {
  it("transition: [a, b] and a list reading a structured token", async () => {
    const r = await sheet({
      colors: { a: "#111111", b: "#222222" },
      effects: { gradient: { g: { type: "linear", stops: [{ color: { ref: "colors.a" } }, { color: { ref: "colors.b" } }] } } },
      components: { box: { css: { backgroundImage: [{ ref: "effects.gradient.g" }, "url(x.png)"], transition: ["color 1s", "opacity 2s"] } } },
    });
    expect(r.file).toContain("background-image: var(--df-gradient-g), url(x.png);");
    expect(r.file).toContain("transition: color 1s, opacity 2s;");
    expect(r.messages.filter((m) => m.code === "css.not-yet")).toEqual([]);
  });
});

describe("item 4: { literal } prints as written and stays a typed length", () => {
  it("a derivation over a literal still builds; a non-length literal is still refused", async () => {
    const { file } = await sheet({ layout: { spacing: { a: { literal: "12px" }, b: { ref: "layout.spacing.a", modifiers: [{ multiply: 2 }] } } } });
    expect(file).toContain("--df-spacing-a: 12px;");
    expect(file).toContain("--df-spacing-b: calc(var(--df-spacing-a) * 2);");
    const bad = await build({ format: 2, typography: { fontSize: { base: 16, bad: { literal: "red" } } } } as never, { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } });
    expect(bad.messages.filter((m) => m.level === "error").map((m) => m.code)).toEqual(["shape.out-of-range"]);
  });
  it("a px literal in a rem slot stays px; a px string converts", async () => {
    const { file } = await sheet({ typography: { fontSize: { base: 16, small: "12px", lit: { literal: "12px" } } } });
    expect(file).toContain("--df-text-lit: 12px;");
    expect(file).toContain("--df-text-small: 0.75rem;");
  });
});
