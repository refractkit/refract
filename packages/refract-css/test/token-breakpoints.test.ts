// Step 265 item 1: a token's own breakpoint values (`at`, a `when` on a token; ADR 0002 decision 5, ADR 0004 decision 4) print in the tokens layer. One `@media` block per window, narrowest last, the media text the parts use for an
// `at`; the default's values right after `:root` (so every mode block, which has the same specificity and comes later, wins: a mode value holds at every width, Q357), a mode cell's own `when` under its selector after the mode blocks.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (theme: R, themes?: R[], options: R = {}) => {
  const r = await build({ format: 2, ...theme } as never, { prefix: "acme", adapters: [{ use: "css", ...options }], ...(themes && { themes }) } as never, { adapters: { css }, ...(themes && { theme: String(themes[0]!["name"]) }) } as never);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return r;
};
const sheet = async (theme: R, options: R = {}): Promise<{ text: string; tokens: string }> => {
  const text = ((await run(theme, undefined, options)).outputs["css"] as Record<string, string>)["theme.css"]!;
  const at = text.indexOf("@layer refract.tokens {");
  const end = text.indexOf("\n}\n", at);
  return { text, tokens: text.slice(at, end + 3) };
};
const at = (s: string, x: string): number => {
  const i = s.indexOf(x);
  expect(i, x).toBeGreaterThanOrEqual(0);
  return i;
};

describe("a token's breakpoint values print", () => {
  it("`at` gives one @media block holding the default selector's rule", async () => {
    const { tokens } = await sheet({ breakpoints: { md: 768 }, layout: { gutters: { base: 16, at: { md: 24 } } } });
    expect(tokens).toBe(`@layer refract.tokens {
  :root {
    --acme-gutter: 16px;
  }

  @media (width >= 768px) {
    :root {
      --acme-gutter: 24px;
    }
  }
}
`);
  });
  it("`when` is the same token as `at`; a reference prints as var(); windows ascend and a shared window is one block", async () => {
    const long = await sheet({
      breakpoints: { md: 768, lg: 1024 },
      layout: {
        spacing: {
          base: 4,
          scale: { xs: 1, sm: 2, md: 4, lg: 6, xl: 8, "2xl": 12 },
          "page-inset": { base: { ref: "layout.spacing.md" }, when: [{ if: { at: "md" }, value: { ref: "layout.spacing.xl" } }, { if: { at: "lg" }, value: { ref: "layout.spacing.2xl" } }] },
        },
        gutters: { base: 16, when: [{ if: { at: "lg" }, value: 32 }, { if: { at: "md" }, value: 24 }] },
      },
    });
    const short = await sheet({
      breakpoints: { md: 768, lg: 1024 },
      layout: {
        spacing: {
          base: 4,
          scale: { xs: 1, sm: 2, md: 4, lg: 6, xl: 8, "2xl": 12 },
          "page-inset": { base: { ref: "layout.spacing.md" }, at: { md: { ref: "layout.spacing.xl" }, lg: { ref: "layout.spacing.2xl" } } },
        },
        gutters: { base: 16, at: { md: 24, lg: 32 } },
      },
    });
    expect(long.tokens).toBe(short.tokens);
    const t = long.tokens;
    expect(t.match(/@media \(width >= 768px\)/g)).toHaveLength(1);
    expect(t.match(/@media \(width >= 1024px\)/g)).toHaveLength(1);
    expect(at(t, "@media (width >= 768px)")).toBeLessThan(at(t, "@media (width >= 1024px)"));
    expect(t).toContain("--acme-spacing-page-inset: var(--acme-spacing-xl);\n      --acme-gutter: 24px;");
    expect(t).toContain("--acme-spacing-page-inset: var(--acme-spacing-2xl);\n      --acme-gutter: 32px;");
  });
  it("an `at` range prints as the parts print it", async () => {
    const { tokens } = await sheet({ breakpoints: { md: 768, lg: 1024 }, layout: { gutters: { base: 16, when: [{ if: { at: { max: "md" } }, value: 8 }, { if: { at: { min: "md", max: "lg" } }, value: 24 }] } } });
    expect(tokens).toContain("@media (width < 768px) {\n    :root {\n      --acme-gutter: 8px;");
    expect(tokens).toContain("@media (768px <= width < 1024px) {\n    :root {\n      --acme-gutter: 24px;");
  });
  it("a minified sheet writes the same blocks", async () => {
    const { text } = await sheet({ breakpoints: { md: 768 }, layout: { gutters: { base: 16, at: { md: 24 } } } }, { minify: true });
    expect(text).toContain("@media (width >= 768px){:root{--acme-gutter:24px;}}");
  });
  it("the media uses the theme's query unit", async () => {
    const { tokens } = await sheet({ breakpoints: { md: 768 }, queryUnit: "em", layout: { gutters: { base: 16, at: { md: 24 } } } });
    expect(tokens).toContain("@media (width >= 48em)");
  });
  it("a theme of such tokens builds with no `css.not-yet` or `css.no-form` message", async () => {
    const r = await run({ breakpoints: { md: 768 }, layout: { gutters: { base: 16, at: { md: 24 } }, spacing: { base: 4, at: { md: 6 } } } });
    expect(r.messages.filter((m) => m.code === "css.not-yet" || m.code === "css.no-form")).toEqual([]);
  });
});

describe("with modes", () => {
  const theme = {
    breakpoints: { md: 768, lg: 1024 },
    modes: { density: ["comfortable", "compact"] },
    layout: { gutters: { base: 16, at: { md: 24 }, modes: { density: { compact: { base: 8, at: { lg: 12 } } } } } },
  };
  it("a mode's block comes after the default's breakpoint values, so the mode value wins at every width", async () => {
    const { tokens } = await sheet(theme);
    // the same specificity (0,1,0): the later rule wins. The cell `compact` holds 8px at md; the base's `at md` is not the cell's.
    expect(at(tokens, "@media (width >= 768px) {\n    :root {")).toBeLessThan(at(tokens, '[data-acme-density="compact"] {'));
    expect(tokens).toContain('[data-acme-density="compact"] {\n    --acme-gutter: 8px;');
  });
  it("a mode cell's own `when` prints under that mode's selector, after the mode blocks", async () => {
    const { tokens } = await sheet(theme);
    expect(tokens).toContain('@media (width >= 1024px) {\n    [data-acme-density="compact"] {\n      --acme-gutter: 12px;');
    expect(at(tokens, '@media (width >= 1024px) {\n    [data-acme-density="compact"]')).toBeGreaterThan(at(tokens, '[data-acme-density="compact"] {\n    --acme-gutter: 8px;'));
  });
  it("the mode value that takes the base says the base's breakpoint values again (its block would hold the base at every width)", async () => {
    const { tokens } = await sheet(theme);
    expect(tokens).toContain('@media (width >= 768px) {\n    [data-acme-density="comfortable"] {\n      --acme-gutter: 24px;');
    // `compact` has a cell of its own: it holds at md, so it is not said again at md
    expect(tokens).not.toContain('@media (width >= 768px) {\n    [data-acme-density="compact"]');
  });
  it("a mode bound to a media query: the cell's own `when` is also said on the binding", async () => {
    const { tokens } = await sheet({
      breakpoints: { md: 768 },
      modes: { theme: { values: ["light", "dark"], default: "light", bind: { dark: "(prefers-color-scheme: dark)" } } },
      layout: { gutters: { base: 16, modes: { theme: { dark: { base: 8, at: { md: 12 } } } } } },
    });
    expect(tokens).toContain('@media (width >= 768px) {\n    [data-acme-theme="dark"] {\n      --acme-gutter: 12px;');
    expect(tokens).toContain("@media (prefers-color-scheme: dark) {\n    @media (width >= 768px) {\n      :root:not(:where([data-acme-theme])) {\n        --acme-gutter: 12px;");
  });
});

describe("brands", () => {
  it("a brand's `at` entry prints under its brand attribute, the default brand's under its own", async () => {
    const { tokens } = await sheet({ breakpoints: { md: 768 }, layout: { gutters: { base: 16, at: { md: 24 } } }, brands: { roomy: { layout: { gutters: { base: 20, at: { md: 32 } } } } } });
    expect(tokens).toContain('[data-acme-brand="roomy"] {\n    --acme-gutter: 20px;');
    expect(tokens).toContain('@media (width >= 768px) {\n    [data-acme-brand="roomy"] {\n      --acme-gutter: 32px;');
    expect(tokens).toContain('[data-acme-brand="default"] {\n      --acme-gutter: 24px;');
  });
});

describe("islands", () => {
  const parent = { breakpoints: { md: 768 }, layout: { gutters: { base: 16, at: { md: 24 } } } };
  it("an island that re-values the token says its breakpoint values on its scope element", async () => {
    const r = await run(parent, [{ name: "main", theme: { format: 2, ...parent } }, { name: "roomy", theme: { format: 2, extends: { format: 2, ...parent }, layout: { gutters: { base: 20, at: { md: 32 } } } }, route: "island" }]);
    const file = (r.outputs["css"] as Record<string, string>)["scopes/roomy.css"]!;
    expect(file).toContain('[data-acme-brand="roomy"] {\n    --acme-gutter: 20px;');
    expect(file).toContain('@media (width >= 768px) {\n    [data-acme-brand="roomy"] {\n      --acme-gutter: 32px;');
  });
});

// The review's M1-M3 (round 1): a token on more than one mode prints each window like the base blocks, every block inside the `@media`, each declaration a toggle expression over the other modes whose legs are the cascade's value
// at that width (the browser truth tables are in packages/browser-tests/test/token-at-modes.test.ts).
describe("a token on two modes", () => {
  const theme = {
    breakpoints: { md: 768, lg: 1024 },
    modes: { density: ["comfortable", "compact"], theme: { values: ["light", "dark"], default: "light", bind: { dark: "(prefers-color-scheme: dark)" } } },
    layout: { gutters: { base: 16, at: { md: 24 }, modes: { density: { compact: { base: 8, at: { lg: 12 } } }, theme: { dark: { base: 18, at: { md: 20 }, modes: { density: { compact: { base: 9, at: { md: 13 } } } } } } } } },
  };
  it("the md window repeats every block: root, the binding, each mode value, with the cascade's leg for each combination", async () => {
    const { tokens } = await sheet(theme);
    const md = tokens.slice(at(tokens, "@media (width >= 768px) {"), at(tokens, "@media (width >= 1024px) {"));
    expect(md).toContain(":root {\n      --acme-gutter: 24px;");
    expect(md).toContain("@media (prefers-color-scheme: dark) {\n      :root:not(:where([data-acme-theme])) {\n        --acme-gutter: var(--acme-density-comfortable, 20px) var(--acme-density-compact, 13px);");
    expect(md).toContain('[data-acme-density="comfortable"] {\n      --acme-gutter: var(--acme-theme-light, 24px) var(--acme-theme-dark, 20px);');
    expect(md).toContain('[data-acme-density="compact"] {\n      --acme-gutter: var(--acme-theme-light, 8px) var(--acme-theme-dark, 13px);');
    expect(md).toContain('[data-acme-theme="light"] {\n      --acme-gutter: var(--acme-density-comfortable, 24px) var(--acme-density-compact, 8px);');
    expect(md).toContain('[data-acme-theme="dark"] {\n      --acme-gutter: var(--acme-density-comfortable, 20px) var(--acme-density-compact, 13px);');
    expect(md).not.toMatch(/\]:where\(\[data-acme-/); // no compound selector: the attributes can sit on different elements
  });
  it("the lg window's legs are the widest earlier window that covers it where the combination writes none (compact+dark is 13 from md)", async () => {
    const { tokens } = await sheet(theme);
    const lg = tokens.slice(at(tokens, "@media (width >= 1024px) {"));
    expect(lg).toContain('[data-acme-density="compact"] {\n      --acme-gutter: var(--acme-theme-light, 12px) var(--acme-theme-dark, 13px);');
    expect(lg).toContain('[data-acme-density="comfortable"] {\n      --acme-gutter: var(--acme-theme-light, 24px) var(--acme-theme-dark, 20px);');
  });
});

describe("a brand and a mode", () => {
  it("the brand's blocks inside the window carry the mode's toggle, the mode cell the brand leaves alone included", async () => {
    const { tokens } = await sheet({
      breakpoints: { md: 768, lg: 1024 },
      modes: { density: ["comfortable", "compact"] },
      layout: { gutters: { base: 16, at: { md: 24 }, modes: { density: { compact: { base: 8, at: { lg: 12 } } } } } },
      brands: { roomy: { layout: { gutters: { base: 20, at: { md: 32 } } } } },
    });
    const md = tokens.slice(at(tokens, "@media (width >= 768px) {"), at(tokens, "@media (width >= 1024px) {"));
    expect(md).toContain('[data-acme-brand="roomy"] {\n      --acme-gutter: var(--acme-density-comfortable, 32px) var(--acme-density-compact, 8px);');
    expect(md).not.toMatch(/\]:where\(\[data-acme-/);
  });
});

describe("an island's later window", () => {
  it("a leg with no cell at the window takes the widest earlier window that covers it, not the base", async () => {
    const parent = { breakpoints: { md: 768, lg: 1024 }, modes: { density: ["comfortable", "compact"] }, layout: { gutters: { base: 16, at: { md: 24 }, modes: { density: { compact: { base: 8, at: { lg: 12 } } } } } } };
    const child = { format: 2, extends: { format: 2, ...parent }, layout: { gutters: { base: 20, at: { md: 32 }, modes: { density: { compact: { base: 9 } } } } } };
    const r = await run(parent, [{ name: "main", theme: { format: 2, ...parent } }, { name: "roomy", theme: child, route: "island" }]);
    const file = (r.outputs["css"] as Record<string, string>)["scopes/roomy.css"]!;
    const lg = file.slice(at(file, "@media (width >= 1024px) {"));
    expect(lg).toContain("--acme-gutter: var(--acme-density-comfortable, 32px) var(--acme-density-compact, 12px);"); // not the island's base 20
  });
});

describe("step 110b: the widths of a token it reads (via)", () => {
  const theme = {
    breakpoints: { md: 768 },
    colors: { ink: { base: "#111111", at: { md: "#222222" } }, soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } },
    layout: { spacing: { gap: { base: 16, at: { md: 24 } }, echo: { ref: "layout.spacing.gap" }, plus: { ref: "layout.spacing.gap", modifiers: [{ add: "4px" }] } } },
  };
  it("a token printed as an expression (var(), calc()) has no rule of its own in the width block: the variable it reads changes there", async () => {
    const { tokens } = await sheet(theme);
    const block = tokens.slice(tokens.indexOf("@media"));
    expect(tokens).toContain("--acme-spacing-echo: var(--acme-spacing-gap);");
    expect(tokens).toContain("--acme-spacing-plus: calc(var(--acme-spacing-gap) + 4px);");
    expect(block).not.toMatch(/spacing-echo|spacing-plus/);
    expect(block).toContain("--acme-spacing-gap: 24px;");
  });
  it("a token printed resolved (a colour derived from a responsive one) keeps its rule at the width", async () => {
    const { tokens } = await sheet(theme);
    const block = tokens.slice(tokens.indexOf("@media"));
    expect(block).toContain("--acme-color-soft: oklch(0.252 0 0 / 0.5);");
    expect(block).toContain("--acme-color-ink: oklch(0.252 0 0);");
  });
});
