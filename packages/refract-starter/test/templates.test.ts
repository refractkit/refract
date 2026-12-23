// M1.T8.S3b (step 190b): the five component templates build clean over the starter, as an app's `include` list names them, and follow its modes.
import { describe, expect, it } from "vitest";
import { build, mergeIncludes } from "@theme-registry/refract/build";
import { css } from "@theme-registry/refract-css";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import starter from "../src/index.ts";
import { templates, templatesDir } from "../src/templates.ts";
import button from "../templates/components/button.theme.ts";
import field from "../templates/components/field.theme.ts";
import card from "../templates/components/card.theme.ts";
import dialog from "../templates/components/dialog.theme.ts";
import menu from "../templates/components/menu.theme.ts";
import type { RawThemeInclude } from "@theme-registry/refract";

const files: Record<(typeof templates)[number], RawThemeInclude> = { "button.theme.ts": button, "field.theme.ts": field, "card.theme.ts": card, "dialog.theme.ts": dialog, "menu.theme.ts": menu };
// The build API takes no `include` list: that key is read by the CLI from the config file, off disk. `mergeIncludes` is the function the CLI calls on the files it read, so the test calls it on the five modules.
const run = async (prefix = "st") => {
  const merged = mergeIncludes({ format: 2, extends: starter }, templates.map((f) => ({ file: `src/components/${f}`, raw: files[f] })));
  const r = await build(merged.theme, { prefix, adapters: [{ use: "css" }] }, { adapters: { css } });
  const sheet = (r.outputs["css"] as Record<string, string> | undefined)?.["theme.css"] ?? "";
  return { r, sheet, merged };
};
const NAMES = ["button", "field", "card", "dialog", "menu"];

describe("the starter's component templates", () => {
  it("the five include files merge and build with the css adapter: no error, no warning, the components in the sheet", async () => {
    const { r, sheet, merged } = await run();
    expect(merged.messages).toEqual([]);
    expect(r.messages.filter((m) => m.level === "error" || m.level === "warning"), JSON.stringify(r.messages)).toEqual([]);
    for (const c of [".st-button", ".st-field", ".st-field-label", ".st-field-input", ".st-field-hint", ".st-field-error", ".st-card", ".st-card-header", ".st-card-body", ".st-card-footer", ".st-dialog", ".st-dialog::backdrop", ".st-dialog-title", ".st-dialog-body", ".st-dialog-actions", ".st-menu", ".st-menu-item"]) {
      expect(sheet, c).toContain(c);
    }
  });

  it("each template file is typed `satisfies RawThemeInclude`, and the names list matches the files in the folder, both ways", () => {
    const onDisk = readdirSync(templatesDir).filter((f) => f.endsWith(".theme.ts"));
    for (const f of templates) expect(onDisk, `${f} is listed but not on disk`).toContain(f);
    for (const f of onDisk) expect(templates as readonly string[], `${f} is on disk but not listed`).toContain(f);
    for (const f of onDisk) expect(readFileSync(resolve(templatesDir, f), "utf8"), f).toMatch(/satisfies RawThemeInclude;\s*$/);
    expect(templates).toHaveLength(5);
  });

  it("the `./templates` subpath of the package resolves to the names and the folder (built entry)", () => {
    const req = createRequire(resolve(__dirname, "x.js"));
    const built = req(req.resolve("@theme-registry/refract-starter/templates")) as { templates: string[]; templatesDir: string };
    expect(built.templates).toEqual([...templates]);
    expect(built.templatesDir).toBe(templatesDir);
  });

  it("drift snapshot: the built theme.css with the five", async () => {
    await expect((await run()).sheet).toMatchFileSnapshot("./drift/theme-with-components.css");
  });

  it("dark and density reach the button: its background and its padding read variables the modes change", async () => {
    const { sheet } = await run();
    const root = sheet.match(/\.st-button[^{,]*\{[^}]*\}/g)?.join("\n") ?? "";
    expect(root).toMatch(/padding-block: var\(--st-spacing-sm\)/);
    expect(root).toMatch(/padding-inline: var\(--st-spacing-md\)/);
    expect(sheet).toMatch(/background-color: var\(--st-color-accent\)/);
    expect(sheet).toMatch(/\[data-st-theme="dark"\][^{]*\{[^}]*--st-color-accent:/);
    expect(sheet).toMatch(/\[data-st-density="compact"\][^{]*\{[^}]*--st-spacing-sm:/);
  });

  it("every component reads colours and lengths from variables, and every colour variable it reads is redefined for dark", async () => {
    const { sheet } = await run();
    const dark = sheet.match(/\[data-st-theme="dark"\]\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(dark).toContain("--st-color-accent:");
    const rules = [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1]!.trim(), body: m[2]! }));
    for (const name of NAMES) {
      const mine = rules.filter((r) => new RegExp(`\\.st-${name}(?![a-z])`).test(r.sel) || new RegExp(`\\.st-${name}-`).test(r.sel));
      expect(mine.length, name).toBeGreaterThan(0);
      const body = mine.map((r) => r.body).join("\n");
      expect(body, `${name}: a literal colour`).not.toMatch(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lch|lab|color)\(/i);
      expect(body, `${name}: a bare px length`).not.toMatch(/\d(?:\.\d+)?px\b/);
      for (const v of new Set([...body.matchAll(/var\((--st-color-[a-z0-9-]+)\)/g)].map((m) => m[1]!))) {
        expect(dark, `${name} reads ${v}, not redefined under [data-st-theme="dark"]`).toContain(`${v}:`);
      }
    }
  });

  it("each header names the class and attributes the template really prints under the app's prefix (`init --starter` copies the files as they are), and never a fixed `st-`", async () => {
    const { sheet } = await run("acme");
    for (const f of templates) {
      const head = readFileSync(resolve(templatesDir, f), "utf8").split("\n").filter((l) => l.startsWith("//")).join("\n");
      expect(head, `${f}: a fixed prefix in the header`).not.toMatch(/\b(?:data-)?st-[a-z]/);
      expect(head, `${f}: the header names the prefix`).toContain("<prefix>");
      const named = head.replaceAll("<prefix>", "acme");
      const classes = [...named.matchAll(/class="(acme-[a-z-]+)"/g)].map((m) => m[1]!);
      const attrs = [...named.matchAll(/\b(data-acme-[a-z-]+)=/g)].map((m) => m[1]!);
      expect(classes.length, `${f}: no class in the header`).toBeGreaterThan(0);
      for (const c of classes) expect(sheet, `${f}: the header says ${c}`).toContain(`.${c}`);
      for (const a of attrs) expect(sheet, `${f}: the header says ${a}`).toContain(a);
    }
  });
});
