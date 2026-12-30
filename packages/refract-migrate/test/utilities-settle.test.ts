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
    const markers = (JSON.parse(readFileSync(join(dir, "migrate-classes.json"), "utf8")) as R)["markers"] as Record<string, string>;
    const prefix = /data-(\w+)-group/.exec(markers["dt-group"]!)![1]!;
    expect(map["dt-utilities-group-hover-padding-sm"]).toBe(`${prefix}-group-hover:p-sm`);
    expect(map["dt-utilities-padding-base"]).toBeNull();
    const report = readFileSync(join(dir, "migrate-report.md"), "utf8");
    expect(report).toContain("the base spacing value has no class");
  });
});

describe("the class map of a run on a JSON theme with no config", () => {
  async function scanned(theme: R, markup: string, pkg = "acme-web"): Promise<{ map: R; stdout: string }> {
    const dir = tmp();
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: pkg }));
    writeFileSync(join(dir, "old.json"), JSON.stringify(theme));
    writeFileSync(join(dir, "a.tsx"), markup);
    let stdout = "";
    expect(await runMigrate(["old.json", "--out", "theme.json", "--scan", "a.tsx"], { cwd: dir, stdout: { write: (t) => (stdout += t) }, stderr: { write: () => undefined } })).toBe(0);
    return { map: JSON.parse(readFileSync(join(dir, "migrate-classes.json"), "utf8")) as R, stdout };
  }
  const theme = { layout: { spacing: { base: "8px", variants: { sm: "4px" } }, container: { base: "fixed" } }, containers: { sideBar: { sizes: { sm: 300 } } }, components: { recipes: { card: { box: { css: { gap: "4px" } }, title: { css: { gap: "2px" } } } } }, utilities: { spacing: { families: ["padding"], states: ["group-hover", "peer-focus"] } } };
  const markup = '<a className="dt-group dt-peer dt-layout-container dt-components-card-box dt-cq-sidebar dt-utilities-padding-sm" />\n';

  it("every class carries the prefix the build prints, and the headline says the prefix changed", async () => {
    const { map, stdout } = await scanned(theme, markup);
    const prefix = String(map["classes"]["dt-utilities-padding-sm"]).split("-")[0]!;
    expect(prefix).not.toBe("dt");
    for (const c of ["dt-layout-container", "dt-components-card-box", "dt-cq-sidebar"]) expect(map["classes"][c], c).toMatch(new RegExp(`^${prefix}-`));
    expect(stdout).toContain(`The class prefix is ${prefix}- now (0.1: dt-)`);
  });
  it("the group and peer markers are no classes: they stand under their own key", async () => {
    const { map } = await scanned(theme, markup);
    expect(Object.keys(map["classes"])).not.toContain("dt-group");
    expect(map["markers"]["dt-group"]).toMatch(/^data-\w+-group attribute/);
    expect(map["markers"]["dt-peer"]).toMatch(/peer variants are not in 0\.2/);
  });
  it("a class joined from parts is a name built at run time", async () => {
    const { map } = await scanned(theme, 'const c = ["dt-utilities", "hover", size].join("-");\nconst d = ["dt", "utilities", "padding", "sm"].join(\'-\');\n');
    expect(Object.keys(map["classes"])).toEqual(expect.arrayContaining(["dt-utilities-hover-*", "dt-utilities-padding-sm-*"]));
  });
});

describe("a container class", () => {
  it("a variant's says the attribute that is the variant now", async () => {
    const dir = tmp();
    writeFileSync(join(dir, "old.json"), JSON.stringify({ layout: { spacing: { base: "8px" }, container: { base: "fluid", variants: { narrow: "fixed" } } } }));
    writeFileSync(join(dir, "a.html"), '<i class="dt-layout-container-narrow"></i>\n');
    expect(await runMigrate(["old.json", "--out", "theme.json", "--scan", "a.html"], { cwd: dir, stdout: { write: () => undefined }, stderr: { write: () => undefined } })).toBe(0);
    const report = readFileSync(join(dir, "migrate-report.md"), "utf8");
    expect(report).toMatch(/dt-layout-container-narrow is the container's variant narrow.*data-\w+-container-variant="narrow" beside the class \w+-container/);
  });
});

describe("the headline", () => {
  it("one class with none has its grammar, and tones that are most of the loss name --keep-tones", () => {
    const one = migrate({ layout: { spacing: { base: "8px", variants: { sm: "4px" } } }, utilities: { spacing: { families: ["padding"] } } });
    expect(one.headline).toContain("(1 has none, listed with why)");
    const tones = migrate({ colors: { ink: "#111111" }, utilities: { colors: true } });
    expect(tones.headline).toContain("--keep-tones");
  });
});

describe("what else prints otherwise is listed", () => {
  it("a fixed container with no breakpoints keeps 0.1's widths, with or without utilities", async () => {
    const widths = { sm: 576, md: 768, lg: 992, xl: 1280 };
    const spacing = { base: "8px" };
    for (const layout of [{ spacing }, { spacing, container: "fixed" }, { spacing, container: { inset: "base" } }, { spacing, container: { base: "fluid", variants: { wide: "fixed" } } }, {}]) {
      const r = migrate({ layout });
      expect(r.raw["breakpoints"], JSON.stringify(layout)).toEqual(widths);
      expect(r.items.some((i) => i.path === "breakpoints" && i.what.includes("576")), JSON.stringify(layout)).toBe(true);
    }
    const built = (await build(migrate({ layout: { spacing } }).raw as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never)) as unknown as { outputs: R };
    const text = String(built.outputs["css"]["theme.css"]);
    for (const w of [576, 768, 992, 1280]) expect(text).toContain(`(width >= ${w}px)`);
    expect(text).not.toContain("(width >= 640px)");
    for (const layout of [{ spacing, container: "fluid" }, { spacing, container: "960px" }]) expect(migrate({ layout }).raw["breakpoints"], JSON.stringify(layout)).toBeUndefined();
    expect(migrate({ layout: { spacing }, breakpoints: { md: 700 } }).raw["breakpoints"]).toEqual({ md: 700 });
  });
  it("a font size written in px prints in rem in its utility and recipe classes", () => {
    const theme = { typography: { fontSize: { base: "16px" } }, utilities: { typography: { families: ["font-size"] } } };
    expect(migrate(theme).items.some((i) => i.what.includes("rem"))).toBe(true);
    expect(migrate({ typography: { fontSize: { base: "16px" } } }).items.some((i) => i.what.includes("print in rem"))).toBe(false);
  });
});
