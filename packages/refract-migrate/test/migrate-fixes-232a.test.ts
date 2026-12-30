// Step 232a (M1.T9.S1 part a, Q1314): the follow-ups step 229's review found in migrate's output: the `generators` counter, the headline printed once, the adapters to install, and the two renames of ADR 0009 decision 5.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { coverage, migrate, runMigrate } from "../src/index.ts";

const HERE = `${__dirname}/`;
const PKG = join(HERE, "..");
const PACKAGES = join(PKG, "..");
const FIX = join(HERE, "fixtures/0.1");
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const tmp = (): string => {
  const d = mkdtempSync(join(tmpdir(), "refract-migrate-232a-"));
  made.push(d);
  return d;
};
type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const rowOf = (old: Dict, ability: string) => {
  const r = migrate(old);
  return { r, row: coverage({ raw: r.raw as Dict, rewrites: r.rewrites, items: r.items }).find((x) => x.ability === ability) };
};

describe("2. the generators row counts only generators", () => {
  const old: Dict = { colors: { brand: { base: "#6d28d9", steps: [100, 500, 900] } }, layout: { spacing: { base: 8, variants: { sm: 4, lg: 16 } } } };
  it("a palette's steps are one `ladder` rewrite and each scale variant a `variant` rewrite", () => {
    const r = migrate(old);
    expect(r.rewrites["ladder"]).toBe(1);
    expect(r.rewrites["variant"]).toBe(3);
  });
  it("the row counts the ladder, not the variants, and its unit says what it counts", () => {
    const { r, row } = rowOf(old, "generators");
    expect(row?.converted).toBe(r.rewrites["ladder"]! + (r.rewrites["ramp"] ?? 0) + (r.rewrites["harmony"] ?? 0) + (r.rewrites["ratio"] ?? 0) + (r.rewrites["algorithm"] ?? 0) + (r.rewrites["lightness-range"] ?? 0));
    expect(row?.converted).toBe(1);
    expect(row?.unit).toBe("palette ladders (steps), scale ramps, ratios and harmonies written (scale variants are not counted)");
  });
  it("scale variants alone make no generators row", () => {
    expect(rowOf({ layout: { spacing: { base: 8, variants: { sm: 4 } } } }, "generators").row).toBeUndefined();
  });
});

describe("4. the headline is on stdout once", () => {
  it("a theme with utilities: the run prints the headline once", async () => {
    const out = tmp();
    let stdout = "";
    const code = await runMigrate([`${FIX}/children/utilities.json`, "--out", join(out, "theme.json")], { cwd: out, stdout: { write: (t) => (stdout += t) }, stderr: { write: () => undefined } });
    expect(code).toBe(0);
    const head = /0\.1 utility classes have a 0\.2 class/g;
    expect(stdout.match(head)?.length).toBe(1);
    // the report keeps its own copy, and the line after the headline on stdout is the summary
    expect(readFileSync(join(out, "migrate-report.md"), "utf8").match(head)?.length).toBe(1);
    expect(stdout).toMatch(/decisions to make · /);
  });
});

describe("4b. no headline", () => {
  it("a theme with no utilities: stdout is the wrote line and the summary line, once", async () => {
    const out = tmp();
    const input = join(out, "old.json");
    writeFileSync(input, JSON.stringify({ colors: { ink: "#111111" } }));
    let stdout = "";
    await runMigrate([input, "--out", join(out, "theme.json")], { cwd: out, stdout: { write: (t) => (stdout += t) }, stderr: { write: () => undefined } });
    expect(stdout).not.toContain("0.2.0 prints none");
    expect(stdout.match(/decisions to make · /g)?.length).toBe(1);
  });
});

describe("3. next steps name the adapters to install, with one spelling", () => {
  it("is looked for from the folder the config is written to, under the 0.2 name only", () => {
    const input = tmp();
    writeFileSync(join(input, "package.json"), JSON.stringify({ name: "acme-web" }));
    mkdirSync(join(input, "node_modules", "@theme-registry"), { recursive: true });
    for (const name of ["refract", "refract-css", "refract-json"]) symlinkSync(join(PACKAGES, name), join(input, "node_modules", "@theme-registry", name), "dir");
    writeFileSync(join(input, "theme.config.ts"), readFileSync(join(FIX, "config/css-json.config.ts"), "utf8").replace('parent: "@acme/base",', ""));
    const runWith = (out: string, ...installed: string[]): string => {
      mkdirSync(join(out, "node_modules"), { recursive: true });
      for (const pkg of installed) {
        mkdirSync(join(out, "node_modules", pkg), { recursive: true });
        writeFileSync(join(out, "node_modules", pkg, "package.json"), "{}");
      }
      const r = spawnSync(process.execPath, [join(PKG, "dist/bin.cjs"), "migrate", "theme.config.ts", "--out", join(out, "theme.json")], { cwd: input, encoding: "utf8" });
      expect(r.status, r.stderr + r.stdout).toBe(0);
      return readFileSync(join(out, "migrate-report.md"), "utf8");
    };
    // the input folder holds the 0.1 packages, and the output folder only @refractkit/css: json is to install
    const one = runWith(join(tmp(), "out"), "@refractkit/css");
    expect(one).toContain("npm install -D @refractkit/json");
    expect(one).not.toContain("npm install -D @refractkit/css");
    // an installed 0.1 adapter is not the 0.2 one: the install line (and the uninstall line) still come
    const two = runWith(join(tmp(), "out"), "@refractkit/css", "@theme-registry/refract-json");
    expect(two).toContain("npm install -D @refractkit/json");
    expect(two).toContain("uninstall the 0.1 adapter packages it imported");
    // the 0.2 names installed: nothing to install
    const three = runWith(join(tmp(), "out"), "@refractkit/css", "@refractkit/json");
    expect(three).not.toContain("npm install -D");
  });
});

describe("5. the two renames of ADR 0009 decision 5", () => {
  it("globals.preset is globals.reset, same value, and is no longer listed under Not built yet when it was the only key", () => {
    for (const v of ["reset", "normalize", "preflight"]) {
      const r = migrate({ colors: { ink: "#111111" }, globals: { preset: v } });
      expect((r.raw as Dict)["globals"]).toEqual({ reset: v });
      expect(r.items.some((i) => i.kind === "unmigrated" && i.path === "globals")).toBe(false);
      expect(r.rewrites["globals-reset"]).toBe(1);
    }
  });
  it("another globals key stays copied and listed", () => {
    const r = migrate({ colors: { ink: "#111111" }, globals: { preset: "normalize", elements: { a: { color: "colors.ink" } } } });
    expect(Object.keys((r.raw as Dict)["globals"]).sort()).toEqual(["elements", "reset"]);
    expect((r.raw as Dict)["globals"]["reset"]).toBe("normalize");
    expect(r.items.some((i) => i.kind === "unmigrated" && i.path === "globals")).toBe(true);
  });
  it("effects.transitions is animation.transitions: the base is the group's `base`, a variant keeps its name, recipes point at the new paths, and the written theme builds", async () => {
    const r = migrate({
      colors: { ink: "#111111" },
      effects: { transitions: { property: "all", duration: 150, timingFunction: "ease", variants: { fast: { property: "all", duration: 80, timingFunction: "ease" } } }, recipes: { card: { default: { transition: "base" }, quick: { transition: "fast" } } } },
    });
    const t = r.raw as Dict;
    expect(t["animation"]["transitions"]).toEqual({ base: { property: "all", duration: 150, timingFunction: "ease" }, fast: { property: "all", duration: 80, timingFunction: "ease" } });
    expect(t["effects"]?.["transitions"]).toBeUndefined();
    expect(t["effects"]["mixins"]["card"]["default"]["css"]["transition"]).toEqual({ ref: "animation.transitions" });
    expect(JSON.stringify(t)).toContain("animation.transitions.fast");
    expect(JSON.stringify(t)).not.toContain("effects.transitions");
    expect(r.items.some((i) => i.kind === "unmigrated" && i.path === "effects.transitions")).toBe(false);
    expect(r.rewrites["transitions"]).toBe(1);
    const b = await build(r.raw as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
    expect(b.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(String((b.outputs as Dict)["css"]?.["theme.css"] ?? "")).toContain("150ms");
  });
  it("a { ref } to the token or a variant, in a component and in a token, follows the move, and the theme builds", async () => {
    const r = migrate({
      colors: { ink: "#111111" },
      effects: { transitions: { property: "opacity", duration: 150, variants: { fast: { property: "transform", duration: 80 } } } },
      components: { recipes: { button: { default: { css: { transition: { ref: "effects.transitions.fast" } } } } } },
    } as Dict);
    const text = JSON.stringify(r.raw);
    expect(text).not.toContain("effects.transitions");
    expect(text).toContain('"ref":"animation.transitions.fast"');
    const b = await build(r.raw as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
    expect(b.messages.filter((m) => m.level === "error")).toEqual([]);
  });
  it("a variant named with a reserved word declines the move: the token stays under Not built yet", () => {
    for (const name of ["default", "base", "modes"]) {
      const r = migrate({ colors: { ink: "#111111" }, effects: { transitions: { property: "all", duration: 150, variants: { [name]: { property: "all", duration: 80 } } } } });
      expect((r.raw as Dict)["animation"]).toBeUndefined();
      expect(r.items.some((i) => i.kind === "unmigrated" && i.path === "effects.transitions"), name).toBe(true);
    }
  });
  it("a valid 0.1 shape this step does not convert (a variant that is a list of parts) stays under Not built yet, where it was", () => {
    const r = migrate({ colors: { ink: "#111111" }, effects: { transitions: { property: "all", duration: 1, variants: { slow: [{ property: "all", duration: 2 }] } } } });
    expect((r.raw as Dict)["effects"]["transitions"]).toBeDefined();
    expect(r.items.some((i) => i.kind === "unmigrated" && i.path === "effects.transitions")).toBe(true);
  });
});
