// What the released 0.1 printed for tokens named like keywords, the `light` state, camelCase breakpoints and containers, recipe classes and a child theme (`fixtures/0.1/utilities-cases-0.1.json`, written by
// `golden/generate-utilities-cases.cjs`), against what the migrated theme builds: the same declarations and values under the same conditions, or the report says so.
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { migrate } from "../src/index.ts";
import type { MigrateResult } from "../src/index.ts";
import { keepName } from "../src/passes/utilities.ts";
import { classesOf, shown } from "./compare-css.ts";
import type { Rule } from "./compare-css.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
interface Printed {
  vars: Record<string, string>;
  classes: Record<string, Rule[]>;
}
const FIX = JSON.parse(readFileSync(`${__dirname}/fixtures/0.1/utilities-cases-0.1.json`, "utf8")) as { cases: Record<string, Printed & { theme: R }>; child: Printed & { parent: R; patch: R } };
const kebabPath = (p: string): string => p.split(".").map((x) => x.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()).join("-");
const made: string[] = [];
afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** The migrated theme built with every name kept, read into the form of `shown`. */
async function built(raw: R, keep: string[], extra: R = {}): Promise<{ messages: string[]; classes: Map<string, Rule[]>; side: Parameters<typeof shown>[1] }> {
  const theme = structuredClone(raw);
  if (keep.length > 0) theme["utilities"] = { ...theme["utilities"], keep };
  const b = (await build(theme as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css }, ...extra } as never)) as unknown as { messages: { level: string; code: string; problem: string }[]; outputs: R; files: R };
  const sheet = classesOf(String(b.outputs["css"]?.["theme.css"] ?? ""), "df-");
  const manifest = JSON.parse(String(b.files?.["manifest.json"] ?? "{}")) as R;
  const tokens = new Map(Object.entries((manifest["tokens"] ?? {}) as R).map(([path, t]) => [String((t as R)["variable"]), kebabPath(path)]));
  return {
    messages: b.messages.filter((m) => m.level === "error" || m.code.startsWith("name.") || m.code === "value.utility-keep-unknown").map((m) => `${m.code} ${m.problem}`),
    classes: sheet.classes,
    side: { token: (v) => tokens.get(v) ?? v, vars: sheet.vars },
  };
}
const oldSide = (p: Printed): Parameters<typeof shown>[1] => ({ token: (v) => kebabPath(v.replace(/^--df-/, "")), vars: new Map(Object.entries(p.vars)) });

/** What 0.2 prints otherwise, each told in the report: `light:` reads the attribute only, and disabled matches aria-disabled too (the same condition here). */
const changed = (name: string, was: string[]): string[] => (/(^|-)light-/.test(name) ? was.filter((d) => !d.startsWith("os:light")) : was);

/** Every utility class of `old` against the build, by the names `r` gives; the listed ones are returned. */
function compare(old: Printed, r: MigrateResult, now: Awaited<ReturnType<typeof built>>): { off: string[]; listed: string[] } {
  const off: string[] = [];
  const listed: string[] = [];
  for (const [name, rules] of Object.entries(old.classes)) {
    if (!name.startsWith("utilities-")) continue;
    const to = keepName(name, "", r.utilityNames, r.raw);
    if (!("to" in to)) {
      if (!(r.utilityNames.lost[to.why] ?? []).includes(name.slice("utilities-".length))) off.push(`${name}: not listed (${to.why})`);
      listed.push(name);
      continue;
    }
    const was = changed(name, shown(rules, oldSide(old)));
    const got = now.classes.has(to.to) ? shown(now.classes.get(to.to)!, now.side) : ["no such class"];
    if (JSON.stringify(was) !== JSON.stringify(got)) off.push(`${name} -> ${to.to}: ${was.join(" | ")} / ${got.join(" | ")}`);
  }
  return { off, listed };
}
const names = (old: Printed, r: MigrateResult): string[] => Object.keys(old.classes).flatMap((n) => ((k) => ("to" in k ? [k.to] : []))(keepName(n, "", r.utilityNames, r.raw)));

for (const label of ["words", "noWords", "modes", "camel"]) {
  describe(`${label}: every 0.1 utility class against the build`, () => {
    const old = FIX.cases[label]!;
    let r: MigrateResult;
    let now: Awaited<ReturnType<typeof built>>;
    beforeAll(async () => {
      r = migrate(old.theme);
      now = await built(r.raw, [...new Set(names(old, r))]);
    }, 60000);
    it("migrate names exactly the classes 0.1 printed", () => {
      expect([...r.utilityNames.old].sort()).toEqual(Object.keys(old.classes).filter((n) => n.startsWith("utilities-")).map((n) => n.slice("utilities-".length)).sort());
    });
    it("each is the same in 0.2, or listed", () => {
      expect(now.messages).toEqual([]);
      expect(compare(old, r, now).off.slice(0, 30)).toEqual([]);
    });
  });
}

describe("what the report says for those", () => {
  it("a token named like a keyword is listed, not mapped to the keyword", () => {
    const r = migrate(FIX.cases["words"]!.theme);
    for (const c of ["utilities-w-full", "utilities-w-screen", "utilities-margin-auto", "utilities-rounded-full", "utilities-aspect-video"]) {
      const k = keepName(c, "", r.utilityNames, r.raw);
      expect((k as { why: string }).why, c).toContain("keyword");
    }
    expect(migrate(FIX.cases["noWords"]!.theme).utilityNames.lost).not.toEqual({});
  });
  it("light: classes apply with the attribute only, and the report says which 0.1 classes did more", () => {
    const r = migrate(FIX.cases["modes"]!.theme);
    const item = r.items.find((i) => i.kind === "utility" && i.what.startsWith("light:"))!;
    expect(item.what).toContain("data-<prefix>-theme=\"light\"");
    expect(item.what).toContain("operating system");
    expect(item.entries.join(" ")).toContain("light-text-ink");
  });
  it("a light state with no light theme mode is listed with that reason", () => {
    const r = migrate({ colors: { ink: "#111111" }, utilities: { colors: { families: ["text"], states: ["light"] } } });
    expect(Object.keys(r.utilityNames.lost).join(" ")).toContain("no theme mode light");
  });
});

describe("recipe classes", () => {
  const old = FIX.cases["recipes"]!;
  let r: MigrateResult;
  let now: Awaited<ReturnType<typeof built>>;
  beforeAll(async () => {
    r = migrate(old.theme);
    now = await built(r.raw, []);
  }, 60000);
  it("are listed old -> new in one item, whether files are scanned or not, and the headline says so", () => {
    expect(r.utilityNames.recipes.map((x) => x.was).sort()).toEqual(Object.keys(old.classes).sort());
    const item = r.items.find((i) => i.kind === "utility" && i.what.includes("recipe class"))!;
    expect(item.entries).toContain("<was>-colors-solid-inkonbrand -> <prefix>-colors-solid-ink-on-brand");
    expect(item.entries).toContain("<was>-layout-stack -> <prefix>-layout-stacks-stack");
    expect(r.headline).toContain("7 recipe classes");
  });
  it("each has 0.1's declarations under 0.1's condition", () => {
    expect(now.messages).toEqual([]);
    const off = r.utilityNames.recipes.flatMap((x) => {
      const was = shown(old.classes[x.was]!, oldSide(old));
      const got = x.now !== undefined && now.classes.has(x.now) ? shown(now.classes.get(x.now)!, now.side) : ["no such class"];
      return JSON.stringify(was) === JSON.stringify(got) ? [] : [`${x.was} -> ${String(x.now)}: ${was.join(" | ")} / ${got.join(" | ")}`];
    });
    expect(off).toEqual([]);
  });
  it("one a clash leaves out is listed with why", () => {
    const c = migrate({ colors: { ink: "#111111", recipes: { solid: { ink: { color: "ink" } } } }, components: { recipes: { colors: { box: { css: { gap: "4px" } }, "solid-ink": { css: { display: "block" } } } } } }, { axes: { colors: { root: "box" } } });
    const x = c.utilityNames.recipes.find((y) => y.was === "colors-solid-ink")!;
    expect(x.now).toBeUndefined();
    expect(x.why).toContain("colors-solid-ink");
    expect(c.items.some((i) => i.entries.some((e) => e.startsWith("<was>-colors-solid-ink: ")))).toBe(true);
  });
});

describe("a child theme", () => {
  const PKG = join(__dirname, "..");
  let dir: string;
  let out: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "refract-migrate-utilities-child-"));
    made.push(dir);
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "df", type: "module" }));
    mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
    cpSync(join(PKG, "node_modules", "@refractkit", "core"), join(dir, "node_modules", "@theme-registry", "refract"), { recursive: true, dereference: false, verbatimSymlinks: true });
    writeFileSync(join(dir, "base.ts"), `export const base = ${JSON.stringify(FIX.child.parent)};\nexport default base;\n`);
    writeFileSync(join(dir, "night.ts"), `import { extendTheme } from "@theme-registry/refract";\nimport base from "./base.ts";\nexport default extendTheme(base, ${JSON.stringify(FIX.child.patch)});\n`);
    mkdirSync(join(dir, "p"));
    mkdirSync(join(dir, "c"));
    const run = (...args: string[]): string => {
      const x = spawnSync(process.execPath, [join(PKG, "dist/bin.cjs"), "migrate", ...args], { cwd: dir, encoding: "utf8" });
      expect(x.status, x.stdout + x.stderr).toBe(0);
      return x.stdout;
    };
    run("base.ts", "--out", "p/theme.json");
    writeFileSync(join(dir, "all.html"), Object.keys(FIX.child.classes).filter((n) => n.startsWith("utilities-")).map((n) => `<i class="dt-${n}"></i>`).join("\n"));
    out = run("night.ts", "--out", "c/theme.json", "--parent", "p/theme.json", "--scan", "all.html");
  });
  it("is settled against parent and child together: it builds, and each of its classes is 0.1's or listed", async () => {
    const parent = JSON.parse(readFileSync(join(dir, "p", "theme.json"), "utf8")) as R;
    const child = JSON.parse(readFileSync(join(dir, "c", "theme.json"), "utf8")) as R;
    const load = async (): Promise<unknown> => ({ theme: parent, format: "json" });
    // the run's own class map, against the build of the child it wrote: no second migration
    const map = (JSON.parse(readFileSync(join(dir, "c", "migrate-classes.json"), "utf8")) as R)["classes"] as Record<string, string | null>;
    const report = readFileSync(join(dir, "c", "migrate-report.md"), "utf8");
    const now = await built(child, [...new Set(Object.values(map).flatMap((to) => (to === null ? [] : [to.slice("df-".length)])))], { file: join(dir, "c", "theme.json"), load });
    expect(now.messages).toEqual([]);
    const off: string[] = [];
    let same = 0;
    for (const [name, rules] of Object.entries(FIX.child.classes).filter(([n]) => n.startsWith("utilities-"))) {
      const to = map[`dt-${name}`];
      if (to === undefined) off.push(`${name}: not in the map`);
      else if (to === null) {
        if (!report.includes(`dt-${name}`)) off.push(`${name}: not listed`);
      } else {
        const was = changed(name, shown(rules, oldSide(FIX.child)));
        const got = now.classes.has(to.slice(3)) ? shown(now.classes.get(to.slice(3))!, now.side) : ["no such class"];
        if (JSON.stringify(was) !== JSON.stringify(got)) off.push(`${name} -> ${to}: ${was.join(" | ")} / ${got.join(" | ")}`);
        else same++;
      }
    }
    expect(off).toEqual([]);
    expect(same).toBeGreaterThan(0);
  }, 60000);
  it("its report has the class list", () => {
    const report = readFileSync(join(dir, "c", "migrate-report.md"), "utf8");
    expect(report).toContain("font-size-muted");
    expect(report).toContain("named another way");
    expect(out).toContain("utility classes");
  });
});
