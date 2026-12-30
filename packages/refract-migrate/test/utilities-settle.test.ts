// What migrate settles so the written theme builds, and what a user is told: the mixin classes, two classes with one name, a component named like a class, the group marker and the theme's class count.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { migrate, runMigrate } from "../src/index.ts";
import { NEW_WORDS, ROWS } from "../src/passes/utilities.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const catalogue = JSON.parse(readFileSync(createRequire(import.meta.url).resolve("@refractkit/core/catalogue.v1.json"), "utf8")) as R;
const made: string[] = [];
afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));
const tmp = (): string => {
  const d = mkdtempSync(join(tmpdir(), "refract-migrate-settle-"));
  made.push(d);
  return d;
};
async function built(raw: unknown): Promise<{ problems: string[]; sheet: string }> {
  const b = (await build(structuredClone(raw) as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never)) as unknown as { messages: { level: string; code: string; problem: string }[]; outputs: R };
  return { problems: b.messages.filter((m) => m.level === "error" || m.code.startsWith("name.") || m.code === "value.utility-keep-unknown").map((m) => `${m.code} ${m.problem}`), sheet: String(b.outputs?.["css"]?.["theme.css"] ?? "") };
}

describe("the keyword names migrate knows are the catalogue's", () => {
  it("each token row lists every keyword 0.2 makes beside it", () => {
    const off: string[] = [];
    for (const r of ROWS) {
      if (r.stem === undefined) continue;
      const entries = Object.values(catalogue.properties as R) as R[];
      const short = entries.flatMap((e) => (e["shorts"] as R[]).filter((s) => s["short"] === r.stem && (s["properties"] as string[]).length > 0));
      const own = short.filter((s) => (s["domains"] as string[])[0]?.endsWith(r.slot!));
      const words = [...new Set(own.flatMap((s) => Object.keys(s["keywords"] as R)))].sort();
      const known = [...(NEW_WORDS[r.name] ?? [])].sort();
      if (JSON.stringify(words) !== JSON.stringify(known)) off.push(`${r.name}: ${words.join(",")} / ${known.join(",")}`);
    }
    expect(off).toEqual([]);
  });
});

const RECIPES = {
  breakpoints: { md: 768 },
  colors: { ink: "#111111", brand: "#4c6ef5", recipes: { solid: { brand: { backgroundColor: "brand" } } } },
  typography: { fontSize: { base: "16px", variants: { sm: "14px" } }, recipes: { text: { label: { fontSize: "sm", variants: { big: { fontSize: "base" } } } } } },
  layout: { spacing: { base: "8px", variants: { sm: "4px" } } },
};

describe("a 0.1 recipe class is a mixin's class", () => {
  it("every mixin is listed by its group, and the build prints the classes 0.1 printed", async () => {
    const r = migrate(RECIPES);
    expect((r.raw["utilities"] as R)["mixins"]).toEqual(["colors.mixins.solid", "typography.mixins.text"]);
    const b = await built(r.raw);
    expect(b.problems).toEqual([]);
    for (const c of ["df-colors-solid-brand", "df-typography-text-label", "df-typography-text-label-big"]) expect(b.sheet).toContain(`.${c} {`);
  });
  it("a mixin whose class is a component part's is left out, and the others of its group are listed one by one", async () => {
    const r = migrate({ ...RECIPES, components: { recipes: { colors: { box: { css: { gap: "4px" } }, "solid-brand": { css: { display: "block" } } } } } }, { axes: { colors: { root: "box" } } });
    expect((r.raw["utilities"] as R)["mixins"]).toEqual(["typography.mixins.text"]);
    expect((await built(r.raw)).problems).toEqual([]);
  });
  it("0.1 left a layout group out of a class whose recipe says it: the scan maps that class too", async () => {
    const dir = tmp();
    writeFileSync(join(dir, "old.json"), JSON.stringify({ layout: { spacing: { base: "8px", variants: { sm: "4px" } }, recipes: { paddings: { "padding-lg": { paddingY: "sm" } } } } }));
    writeFileSync(join(dir, "a.html"), '<b class="dt-layout-padding-lg"></b>\n');
    expect(await runMigrate(["old.json", "--out", "theme.json", "--scan", "a.html"], { cwd: dir, stdout: { write: () => undefined }, stderr: { write: () => undefined } })).toBe(0);
    const map = (JSON.parse(readFileSync(join(dir, "migrate-classes.json"), "utf8")) as R)["classes"] as Record<string, string | null>;
    expect(map["dt-layout-padding-lg"]).toMatch(/-layout-paddings-padding-lg$/);
  });
  it("a recipe is no token: 0.1 made no utility class of it", () => {
    const r = migrate({ ...RECIPES, utilities: { colors: { families: ["background"] } } });
    expect(r.utilityNames.old.filter((n) => n.includes("recipes"))).toEqual([]);
  });
  it("a theme with no recipe and no utilities gets no utilities key", () => {
    expect(migrate({ colors: { ink: "#111111" } }).raw["utilities"]).toBeUndefined();
  });
});

describe("two classes with one name", () => {
  const theme = {
    colors: { ink: "#111111", muted: "#888888", current: "#000000" },
    typography: { fontSize: { base: "16px", variants: { muted: "13px", center: "20px" } }, fontFamily: { base: "Inter", variants: { bold: "Georgia" } }, fontWeight: { base: 400, variants: { bold: 700 } } },
    borders: { radius: { base: "4px", variants: { full: "12px", none: "2px" } }, width: { base: "1px", variants: { muted: "2px" } } },
    utilities: { colors: true, typography: true, borders: true, layout: { families: ["text-align"] } },
  };
  it("the colour keeps it before the size and the width, the weight before the family, a keyword before a token; the written theme builds", async () => {
    const r = migrate(theme);
    const u = r.raw["utilities"] as R;
    expect(u["typography"]["exclude"]).toEqual(expect.arrayContaining(["typography.fontSize.muted", "typography.fontSize.center", "typography.fontFamily.bold"]));
    expect(u["borders"]["exclude"]).toEqual(["borders.width.muted"]);
    expect(u["radii"]["exclude"]).toEqual(["borders.radius.full", "borders.radius.none"]);
    expect((await built(r.raw)).problems).toEqual([]);
    expect(Object.values(r.utilityNames.lost).flat()).toEqual(expect.arrayContaining(["font-size-muted", "font-size-center", "border-width-muted", "font-family-bold", "rounded-full", "background-current"]));
  });
  it("a component or a part named like a utility class is renamed, and the class is kept", async () => {
    const r = migrate(
      { colors: { ink: "#111111", muted: "#888888" }, components: { recipes: { flex: { box: { css: { gap: "4px" } } }, text: { box: { css: { gap: "4px" } }, muted: { css: { gap: "2px" } } } } }, utilities: { colors: true, layout: { families: ["display"] } } },
      { axes: { flex: { root: "box" }, text: { root: "box" } } },
    );
    expect(Object.keys(r.raw["components"] as R)).toContain("flex-ui");
    expect(r.items.some((i) => i.kind === "check" && i.what.includes("utility class flex"))).toBe(true);
    expect((await built(r.raw)).problems).toEqual([]);
  });
});

describe("what a user reads", () => {
  it("the run says how many classes the migrated theme has, and the scan maps the group marker to its attribute", async () => {
    const dir = tmp();
    writeFileSync(join(dir, "old.json"), JSON.stringify({ colors: { ink: "#111111" }, layout: { spacing: { base: "8px", variants: { sm: "4px" } } }, utilities: { spacing: { families: ["padding"], states: ["group-hover"] } } }));
    writeFileSync(join(dir, "a.html"), '<a class="dt-group"><b class="dt-utilities-group-hover-padding-sm dt-utilities-padding-base"></b></a>\n');
    let stdout = "";
    const code = await runMigrate(["old.json", "--out", "theme.json", "--scan", "a.html"], { cwd: dir, stdout: { write: (t) => (stdout += t) }, stderr: { write: () => undefined } });
    expect(code).toBe(0);
    // p-sm, p-none, and each again under group-hover
    expect(stdout).toContain("The migrated theme has 4 utility classes. ");
    const map = (JSON.parse(readFileSync(join(dir, "migrate-classes.json"), "utf8")) as R)["classes"] as Record<string, string | null>;
    const prefix = /data-(\w+)-group/.exec(map["dt-group"]!)![1]!;
    expect(map["dt-utilities-group-hover-padding-sm"]).toBe(`${prefix}-group-hover:p-sm`);
    expect(map["dt-utilities-padding-base"]).toBeNull();
    const report = readFileSync(join(dir, "migrate-report.md"), "utf8");
    expect(report).toContain("the base spacing value has no class");
  });
});
