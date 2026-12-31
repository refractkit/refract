// Step 206b: the review's findings on `refract migrate` for 0.1's styled-components. A second app, written the ways the first fixture was not (a barrel, default imports, a `.jsx` file, a second instance, the parameter forms,
// `ThemeContext`, comparisons in a template): each proposed line is pasted into its files, which then type-check but for the places the report lists, and render on the server.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { migrate, paste, places, project, read, render, types } from "./helpers/styled-app.ts";
import type { Run } from "./helpers/styled-app.ts";

const APP = ["src/main.tsx", "src/Nav.tsx", "src/Params.tsx", "src/Plain.jsx", "src/styles/index.ts"];
const at = (run: Run, file: string): string[] => places(run.items).filter((p) => p.file === file).map((p) => `${p.line} ${p.said}`);
/** The places of `file` as one text, each asserted by a part of it. */
const holds = (run: Run, file: string, parts: readonly string[]): void => {
  const said = at(run, file).join("\n");
  for (const part of parts) expect(said).toContain(part);
};

describe("206b. the review's app", () => {
  let run: Run;
  beforeAll(() => {
    run = migrate(project({ fixture: "app-styled-206b", range: null }));
  });

  it("M1: names read through the app's own barrel are converted, and imported from the styled module", () => {
    holds(run, "src/Nav.tsx", [
      'write `import { alpha, buttonStyles, cardStyles, media, mix, mode, theme, vars } from "@refract-theme/sc/styled"; import { gap } from "./styles";` in place of this import',
      "write `vars.colors.accent.text` in place of `theme.colors.accentText`",
      'write `mix(vars.colors.accent.base, "black", "78%")` in place of `darken(theme.colors.accent, 10)`',
      'write `mix(vars.colors.accent.base, "white", "82%")` in place of `lighten(theme.colors.accent, 10)`',
      "write `alpha(vars.colors.accent.base, 0.5)` in place of `alpha(theme.colors.accent, 50)`",
      "write `alpha(theme.colors.ink, (pct) / 100)` in place of `alpha(theme.colors.ink, pct)`",
      "write `mode.theme.dark` in place of `colorScheme.dark`",
      "write `mode.theme.light` in place of `colorScheme.light`",
    ]);
    // the barrel's own lines
    expect(at(run, "src/styles/index.ts").filter((l) => l.includes("delete this re-export"))).toHaveLength(5);
    // a barrel of a barrel, as a namespace
    holds(run, "src/Barrels.tsx", ["write `vars.colors.danger` in place of `S.theme.colors.danger`", "write `mode.theme.dark` in place of `S.colorScheme.dark`", "write `cardStyles.title()` in place of `S.componentsCardTitle`"]);
  });

  it("M1: what a barrel cannot give is listed, and names it", () => {
    holds(run, "src/Barrels.tsx", ['4 read through "./styles/derived", not converted: `ink`, `palette`', '6 `gone` from "@app/nowhere", a path that could not be followed to a file', "13 read here, not converted: `ink`, `palette.ink`, `gone.md.min`"]);
    // an alias of the barrel is followed
    holds(run, "src/Barrels.tsx", ["write `aliased.colors.accent.text` in place of `aliased.colors.accentText`"]);
  });

  it("M2, M3: a JavaScript file of the second instance gets that instance's module and no import type", () => {
    const said = at(run, "src/Plain.jsx").join("\n");
    expect(said).toContain('write `import { media, theme, vars } from "@refract-theme/sc-js/styled";` in place of this import');
    expect(said).toContain("write `p.theme.layout.spacing.xs` in place of `p.theme.layout.spacingXs`");
    expect(said).not.toContain("import type");
    expect(run.report).toContain('the instance sc-js is "@refract-theme/sc-js/styled"');
  });

  it("M4: a default import of media is bound", () => {
    holds(run, "src/Params.tsx", ["write `media.up(\"md\")` in place of `defaultMedia.md.min`"]);
    holds(run, "src/Plain.jsx", ['write `media.up("lg")` in place of `media.lg.min`']);
  });

  it("M5: a renamed theme, the parameter forms and ThemeContext; names taken apart are listed, and so is each read of them", () => {
    holds(run, "src/Params.tsx", [
      'write `mix(vars.colors.ink, "white", "73%")` in place of `appTheme.lighten(appTheme.colors.ink, 20)`',
      "no 0.2 line for `const { colors, layout } = appTheme`: names taken from the theme",
      "write `vars.layout.spacing.sm` in place of `space.spacingSm`",
      "write `vars.layout.spacing.md` in place of `t.layout.spacingMd`",
      "16 read here, not converted: `colors.ink`",
      "17 read here, not converted: `layout.spacingXs`",
      "write `ctx?.colors.accent.base` in place of `ctx?.colors.accent`",
    ]);
  });

  it("M6: a recipe beside a converted token on one line has its line too", () => {
    const said = at(run, "src/Nav.tsx").filter((l) => l.startsWith("17 ")).join("\n");
    expect(said).toContain("write `cardStyles.root()` in place of `componentsCardRoot`");
    expect(said).toContain("in place of `p.theme.colors.accentText`");
  });

  it("D1-D3: `?.` is kept, JavaScript inside a template gets numbers, .query keeps its @media", () => {
    // `theme?.colors.danger` is right as it is written
    expect(at(run, "src/Params.tsx").join("\n")).not.toContain("colors.danger");
    holds(run, "src/Params.tsx", ["12 write `Number(theme.typography.fontWeight.bold)`", "13 write `Number(theme.typography.fontWeight.bold)`", "14 write `Number(appTheme.typography.lineHeight)`"]);
    holds(run, "src/Nav.tsx", ['write `@media ${media.up("md").query}` in place of `${media.md.min.query}`']);
  });

  it("D4-D7, L1, L3, L4, L6: what the report says around the lines", () => {
    expect(run.report).not.toContain("no scheme tagged");
    expect(run.report).not.toContain("no tagged template");
    expect(run.report).not.toContain("is not migrated");
    expect(run.report).toContain("The files are read as text, so a usage can be missed: type-check the app after the move");
    holds(run, "src/Clash.tsx", ['write `import { media as refractMedia, mix, theme, vars as refractVars } from "@refract-theme/sc/styled";', 'write `mix("#336699", "white"']);
    holds(run, "src/Nav.tsx", ["from the guess at components.card", 'write `buttonStyles.root({ kind: "primary" })` in place of `componentsButtonPrimary` (a string']);
    // the theme is not read in main.tsx once the provider takes providerTheme
    holds(run, "src/main.tsx", ['write `import { GlobalStyle, providerTheme } from "@refract-theme/sc/styled";']);
    const table = run.items.find((i) => i.path === "styled.usages");
    expect(table?.entries.join("\n") ?? "").not.toContain("accent");
    expect(table?.entries.length ?? 0).toBeLessThan(6);
    expect(run.report).toContain("delete 0.1's styled-components files in ./generated/sc: theme.ts");
    expect(run.report).toContain("`tsc` fails while they are there");
  });

  it("the breaks: a missing breakpoint, a recipe as an argument, the app's own theme, the fonts and the peer", () => {
    holds(run, "src/Clash.tsx", ['no 0.2 line for `theme.media.between("sm", "xl")`: the written theme has no breakpoint xl', "no 0.2 line for `componentsCardRoot`: a fragment is a string", "write `refractVars.colors.accent.text`", 'write `refractMedia.up("md")`']);
    expect(at(run, "src/Own.tsx")).toEqual([]);
    expect(run.report).toContain('import "@refract-theme/sc/styled/fonts.css"; once');
    expect(run.report).toContain("install styled-components 6.4.0 or later, the adapter's peer: npm install styled-components@^6.4.0");
  });

  it("each proposed line type-checks but for the places listed, and renders", () => {
    paste(run, APP);
    const listed = new Set(places(run.items).filter((p) => /^(?:no 0\.2 line|read here)/.test(p.said)).map((p) => `${p.file}:${p.line}`));
    const errors = types(run.dir, "generated", APP);
    expect(errors.filter((e) => !listed.has(e.split(" ")[0]!))).toEqual([]);
    // the listed places, written by hand
    const hand: [string, string, string][] = [
      ["src/Params.tsx", "const { colors, layout } = appTheme;", ""],
      ["src/Params.tsx", "${colors.ink}", "${vars.colors.ink}"],
      ["src/Params.tsx", "${layout.spacingXs}", "${vars.layout.spacing.xs}"],
    ];
    for (const [file, was, now] of hand) writeFileSync(join(run.dir, file), read(run.dir, file).replace(was, () => now));
    expect(types(run.dir, "generated", APP)).toEqual([]);
    const { html, css } = render(run.dir, "generated", APP, "src/main.tsx");
    expect(html).toContain("consumer");
    expect(html).toContain("dt-card-title");
    expect(css).toContain("@media (width >= 768px)");
    expect(css).not.toMatch(/undefined|\[object|NaN|=>/);
  });
});
