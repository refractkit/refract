// Step 206: `refract migrate` of a project on 0.1's styled-components. The instance is written live, and every line the report proposes for the fixture is pasted into its files, which then type-check
// against the written output and render on the server.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { allowsLess } from "../src/config.ts";
import { escape, migrate, node, paste, places, project, read, render, types } from "./helpers/styled-app.ts";
import type { Run } from "./helpers/styled-app.ts";

/** `Gone.tsx` holds the usages that have no 0.2 line. */
const APP = ["src/App.tsx", "src/Card.tsx", "src/Tools.tsx"];
const OUT = "generated/sc";

describe("206. a project on 0.1's styled-components, the only target", () => {
  let run: Run;
  beforeAll(() => {
    run = migrate(project());
  });

  it("writes the instance live, says what to install and mount, and the config builds styled/", () => {
    const config = read(run.dir, "refract.config.ts");
    expect(config).toContain('use: "styled-components"');
    expect(config).toContain("js: false");
    expect(config).not.toContain("//     {");
    expect(run.status, run.output).toBe(0);
    for (const f of ["index.ts", "styles.ts", "default-theme.ts", "components/button.ts"]) expect(existsSync(join(run.dir, OUT, "styled", f)), f).toBe(true);
    // the adapter is linked in, so it is not named to install
    expect(run.report).not.toContain("npm install -D @refractkit/styled-components");
    expect(run.report).toContain("npm install styled-components@^6.4.0");
    expect(run.report).toContain('render <GlobalStyle /> from "@refract-theme/styled" once');
    expect(run.report).toContain('"@refract-theme/*": ["./generated/sc/*"]');
    expect(run.report).not.toContain("commented out (not built yet)");
    // the renamed files are the ones written
    expect(run.report).toContain("styled/default-theme.ts");
    expect(run.report).not.toContain("styled/index.js");
  });

  it("names the exact line of each usage", () => {
    const said = places(run.items).map((p) => `${p.file}:${p.line} ${p.said}`).join("\n");
    for (const s of [
      "write `vars.colors.brand.base` in place of `theme.colors.brand`",
      "write `Number(theme.typography.fontWeight.bold)` in place of `theme.typography.fontWeightBold`",
      "write `vars.colors.brand.text` in place of `props.theme.colors.brandText`",
      "write `buttonStyles.loud()` in place of `componentsButtonLoud`",
      'write `pillStyles.root({ kind: "soft" })` in place of `recipes.components.pill.soft`',
      'write `chipStyles.root({ size: "lg" })` in place of `R.componentsChipRootSizeLg`',
      "write `dropdownMenuStyles.root()` in place of `R.componentsDropdownMenuItem`",
      'write `mixins.typography("text.label")` in place of `typographyTextLabel`',
      'write `media.up("md")` in place of `media.md.min`',
      "write `css` in place of `media.lg.max`",
      'write `media.only("sm")` in place of `media.sm.exact`',
      'write `media.down("md")` in place of `media.max("sm")`',
      'write `media.between("sm", "lg")` in place of `theme.media.between("sm", "lg")`',
      "write `mode.theme.dark` in place of `scheme.dark`",
      'write `mix(vars.colors.ink, "white", "87%")` in place of `theme.lighten(theme.colors.ink, 10)`',
      "write `alpha(vars.colors.brand.base, 0.5)` in place of `p.theme.alpha(p.theme.colors.brand, 50)`",
      "write `theme={providerTheme}` in place of `theme={theme}`",
    ])
      expect(said).toContain(s);
    for (const s of ["`colorsSolidBrand`", "`p.theme.modes.dark.colors.brand`", "`theme.colors.brandLighter`", "`theme.colors[name]`", "`const { colors } = theme`", "`setL`", 'orientation: "portrait"', "DefaultTheme"]) expect(said).toMatch(new RegExp(`no 0\\.2 line for [^\\n]*${escape(s)}`));
  });

  it("each proposed line type-checks and renders where the report puts it", () => {
    paste(run, APP);
    expect(types(run.dir, OUT, APP)).toEqual([]);
    const { html, css } = render(run.dir, OUT, APP, "src/App.tsx");
    expect(html).toContain("Menu&#x27;s title");
    expect(css).toContain("var(--dt-color-brand)");
    expect(css).toContain("color-mix(in oklch");
    expect(css).toContain("(width >= 768px)");
    expect(css).not.toMatch(/undefined|\[object|NaN|=>/);
  });

  it("the component it offers in place of a styled() that held one recipe, and every fragment of the table, type-check and render", () => {
    const offered = run.items.flatMap((i) => /render (<[^>]+>) where it stands, with import \{ ([^}]+) \}/.exec(i.what)?.slice(1).join("|") ?? []);
    expect(offered.length).toBeGreaterThan(2);
    // beside the places the table is short: the whole of it is a run with no scan's
    const table = migrate(project(), []).items.find((i) => i.path === "styled.usages")!;
    const recipes = table.entries.flatMap((e) => /^components\S+ → \$\{(.+?)\}(?:, or (<.+>))?$/.exec(e)?.slice(1).join("|") ?? []);
    const names = new Set(["GlobalStyle"]);
    const styled: string[] = [];
    const jsx: string[] = [];
    for (const o of offered) {
      const [tag, imported] = o.split("|") as [string, string];
      names.add(imported.trim());
      jsx.push(tag.replace(/>$/, " />"));
    }
    for (const [k, r] of recipes.entries()) {
      const [fragment, component] = r.split("|") as [string, string | undefined];
      names.add(/^\w+/.exec(fragment)![0]);
      styled.push(`const F${k} = styled.div\`\${${fragment}}\`;`);
      jsx.push(`<F${k} />`);
      if (component !== undefined && component !== "") {
        names.add(/^<(\w+)/.exec(component)![1]!);
        jsx.push(component.replace(/>$/, " />"));
      }
    }
    writeFileSync(join(run.dir, "src/Offered.tsx"), `import styled from "styled-components";\nimport { ${[...names].join(", ")} } from "@refract-theme/styled";\n${styled.join("\n")}\nexport const App = () => (\n  <>\n    <GlobalStyle />\n    ${jsx.join("\n    ")}\n  </>\n);\n`);
    expect(types(run.dir, OUT, ["src/Offered.tsx"])).toEqual([]);
    expect(render(run.dir, OUT, ["src/Offered.tsx"], "src/Offered.tsx").css).toContain("inline-flex");
  });
});

describe("206. with the css adapter listed too", () => {
  let run: Run;
  beforeAll(() => {
    run = migrate(
      project({ edit: (dir) => {
        const file = join(dir, "theme.config.ts");
        const config = readFileSync(file, "utf8")
          .replace("import ", 'import { createCssAdapter } from "@theme-registry/refract-css";\nimport ')
          .replace('{ name: "sc",', '{ name: "css", adapter: createCssAdapter(), outDir: "generated/css" },\n    { name: "sc",');
        writeFileSync(file, config);
      } }),
    );
  });

  it("says to link theme.css and render no GlobalStyle, and that builds and renders", () => {
    expect(run.status, run.output).toBe(0);
    const config = read(run.dir, "refract.config.ts");
    const css = /import "(@refract-theme[^"]*theme\.css)"; once at the app's root and render no <GlobalStyle \/>/.exec(run.report)?.[1];
    expect(css, run.report).toBeDefined();
    expect(run.report).not.toContain("render <GlobalStyle />");
    const [, out] = /"paths": \{ "@refract-theme": \["\.\/([^"]+)\/index"\]/.exec(run.report)!;
    expect(existsSync(join(run.dir, out!, css!.slice("@refract-theme/".length))), `${css} under ${out}\n${config}`).toBe(true);
    paste(run, APP);
    const app = read(run.dir, "src/App.tsx");
    expect(app).not.toContain("<GlobalStyle />");
    expect(app.split(`import "${css}";`)).toHaveLength(2);
    expect(types(run.dir, out!, APP)).toEqual([]);
    expect(render(run.dir, out!, APP, "src/App.tsx").html).toContain("one");
  });
});

describe("206. the styled-components range", () => {
  it("is raised when it allows less than 6.4.0", () => {
    for (const r of ["^6.1.0", "^6", "~6.3.9", ">=5", "*", "5.x || ^6.4.0", "6.0.0 - 6.9.0"]) expect(allowsLess(r, [6, 4, 0]), r).toBe(true);
    for (const r of ["^6.4.0", "~6.4.2", "6.4.0", ">=6.4.0 <7", "^7.0.0", "^6.4.0 || ^7"]) expect(allowsLess(r, [6, 4, 0]), r).toBe(false);
    for (const r of ["workspace:*", "catalog:", "latest"]) expect(allowsLess(r, [6, 4, 0]), r).toBeUndefined();
  });
  it("names the 0.2 adapter to install where it is not installed", () => {
    const dir = project({ edit: (d) => rmSync(join(d, "node_modules/@refractkit/styled-components")) });
    const r = node(dir, "refract-migrate/dist/bin.cjs", "migrate", "theme.config.ts");
    expect(r.status, r.stderr + r.stdout).toBe(0);
    expect(read(dir, "migrate-report.md")).toContain("npm install -D @refractkit/styled-components");
  });
  it("is left alone when it does not", () => {
    const run = migrate(project({ range: "^6.4.0" }));
    expect(run.report).not.toContain("npm install styled-components@");
  });
});
