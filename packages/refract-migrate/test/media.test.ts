// Step 221 (M1.T7.S14): `refract migrate` of breakpoints, containers, the media unit and the colour-scheme options (Q1229, Q1230, Q1265 to Q1268). The 0.1 side of each comparison is what 0.1 itself printed
// (`fixtures/0.1/media-0.1.json`, made by `golden/generate-media.cjs` from the 0.1 library: this test never reads that library); the 0.2 side is the CSS that core and the css adapter build from the migrated
// theme. Both are parsed to the same thing, the window each declaration holds in (a width range of a `@media` or of a `@container`), and the windows are compared.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { css } from "@theme-registry/refract-css";
import { migrate } from "../src/index.ts";
import type { ReportItem } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const HERE = `${__dirname}/`;
const PKG = join(HERE, "..");
const PACKAGES = join(PKG, "..");
const FIXTURES = join(HERE, "fixtures/0.1");
const fixture = (name: string): R => JSON.parse(readFileSync(join(FIXTURES, name), "utf8")) as R;
const golden = fixture("media-0.1.json");
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

/** A project folder holding a 0.1 config fixture (and `media.json`, which the media fixture reads), with core and the adapters linked in. */
function project(config?: string, files: Record<string, string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), "refract-migrate-media-"));
  made.push(dir);
  if (config !== undefined) writeFileSync(join(dir, "c.config.ts"), readFileSync(join(FIXTURES, "config", config), "utf8"));
  writeFileSync(join(dir, "media.json"), readFileSync(join(FIXTURES, "media.json"), "utf8"));
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "acme-web" }));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
  for (const name of ["refract", "refract-css", "refract-json", "refract-scss", "refract-styled-components"]) symlinkSync(join(PACKAGES, name), join(dir, "node_modules", "@theme-registry", name), "dir");
  return dir;
}
const cli = (dir: string, input: string, env: Record<string, string> = {}) => spawnSync(process.execPath, [join(PKG, "dist/bin.js"), "migrate", "--json", input], { cwd: dir, encoding: "utf8", env: { ...process.env, ...env } });
const read = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
const itemsOf = (stdout: string): ReportItem[] => (JSON.parse(stdout) as { result: { items: ReportItem[] } }).result.items;
const at = (items: ReportItem[], path: string): ReportItem[] => items.filter((i) => i.path === path);
const BUILD = { prefix: "df", adapters: [] } as never;
const built = (raw: unknown) => build(raw as never, BUILD, { adapters: [] } as never);
const problems = (b: Awaited<ReturnType<typeof built>>, level: string): string[] => b.messages.filter((m) => m.level === level).map((m) => `${m.code} ${m.path}`);
/** The CSS the css adapter prints for a migrated theme (core's build, `prefix` as given). */
async function cssOf(raw: unknown, prefix = "df"): Promise<string> {
  const b = await build(raw as never, { prefix, adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
  expect(b.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`)).toEqual([]);
  return (b.outputs as R)["css"]["theme.css"] as string;
}

// ---- the window a declaration holds in, from the CSS of either version
type Manifest = { breakpoints: Record<string, { px: number; query: string }>; containers: Record<string, { anchor: string; sizes: Record<string, number> }> };
const manifestOf = (b: Awaited<ReturnType<typeof built>>): Manifest => JSON.parse(b.files["manifest.json"] as string) as Manifest;
const px = (n: string, unit: string): number => Number(n) * (unit === "px" ? 1 : 16);
/** `[from, up to)` in px of a prelude: 0.1's `(min-width: a) and (max-width: b)` (its max is the next edge less 0.02) or 0.2's `(a <= width < b)`, `(width >= a)`, `(width < b)`. */
function bounds(cond: string): [number, number] {
  let lo = 0;
  let hi = Infinity;
  for (const m of cond.matchAll(/\(min-width:\s*([\d.]+)(px|em|rem)\)/g)) lo = Math.max(lo, px(m[1]!, m[2]!));
  for (const m of cond.matchAll(/\(max-width:\s*([\d.]+)(px|em|rem)\)/g)) hi = Math.min(hi, Math.round(px(m[1]!, m[2]!) + 0.02));
  for (const m of cond.matchAll(/\(width >= ([\d.]+)(px|em|rem)\)/g)) lo = Math.max(lo, px(m[1]!, m[2]!));
  for (const m of cond.matchAll(/\(width < ([\d.]+)(px|em|rem)\)/g)) hi = Math.min(hi, px(m[1]!, m[2]!));
  for (const m of cond.matchAll(/\(([\d.]+)(px|em|rem) <= width < ([\d.]+)(px|em|rem)\)/g)) {
    lo = Math.max(lo, px(m[1]!, m[2]!));
    hi = Math.min(hi, px(m[3]!, m[4]!));
  }
  return [lo, hi];
}
/** Every declaration of a stylesheet (custom properties left out) with the windows it holds in: `base` outside any width query, `media [lo, hi)`, or `container <name> [lo, hi)` (a name compared without its prefix, hyphens or case). */
function windowsOf(sheet: string): Map<string, Set<string>> & { queried: Set<string> } {
  const out = Object.assign(new Map<string, Set<string>>(), { queried: new Set<string>() });
  const stack: string[] = [];
  let buf = "";
  const here = (): string => {
    const q = [...stack].reverse().find((p) => p.startsWith("@media") || p.startsWith("@container"));
    if (q === undefined) return "base";
    const m = /^@(media|container)\s+(.*)$/.exec(q)!;
    const name = m[1] === "container" ? /^([\w-]+)\s/.exec(m[2]!)?.[1]?.replace(/^df-/, "").replace(/-/g, "").toLowerCase() : undefined;
    const [lo, hi] = bounds(m[2]!);
    // 0.1 printed a min of 0 (the zero-width breakpoint) as a query: it is every width
    return lo === 0 && hi === Infinity && m[1] === "media" ? "base" : `${m[1]}${name === undefined ? "" : ` ${name}`} [${lo}, ${hi})`;
  };
  for (const ch of sheet.replace(/\/\*[\s\S]*?\*\//g, "")) {
    if (ch === "{") {
      stack.push(buf.trim());
      buf = "";
    } else if (ch === ";" || ch === "}") {
      const d = buf.trim();
      // the container's own declaration (0.1: container-type and container-name, 0.2: the `container` shorthand) is the anchor's, listed by naming.ts
      if (d.includes(":") && !d.startsWith("--") && !d.startsWith("@") && !d.startsWith("container")) {
        const key = d.replace(/\s+/g, " ");
        (out.get(key) ?? out.set(key, new Set()).get(key)!).add(here());
        if (stack.some((p) => p.startsWith("@media") || p.startsWith("@container"))) out.queried.add(key);
      }
      buf = "";
      if (ch === "}") stack.pop();
    } else buf += ch;
  }
  return out;
}
/** The declarations (`padding-top: 2px`) the components of a migrated theme write, in a `css` of the part or of a `when` entry: what a component prints (the layout structures print theirs elsewhere, step 220b's). */
function componentDecls(raw: R): Set<string> {
  const out = new Set<string>();
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (typeof node !== "object" || node === null) return;
    for (const [k, v] of Object.entries(node as R)) {
      if (k === "css" && typeof v === "object" && v !== null) for (const [p, x] of Object.entries(v as R)) out.add(`${p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}: ${String(x)}`);
      else walk(v);
    }
  };
  walk(raw["components"]);
  return out;
}
/** Every declaration of a component 0.1 printed inside a width query holds in the same windows in the 0.2 CSS (the zero-width min 0.1 printed as a query is the base). */
function expectSameWindows(old: string, now: string, raw: R): void {
  const mine = componentDecls(raw);
  const was = windowsOf(old);
  const is = windowsOf(now);
  const compared = [...was.queried].filter((d) => mine.has(d));
  expect(compared.length).toBeGreaterThan(0);
  for (const decl of compared) expect([...(is.get(decl) ?? [])].sort(), decl).toEqual([...was.get(decl)!].sort());
}

/** The 0.1 config fixture of the colour-scheme options, run through the command: the targets come from the environment. */
const go = (env: Record<string, string>) => {
  const dir = project("scheme.config.ts");
  const r = cli(dir, "c.config.ts", env);
  return { dir, r, items: r.stdout.trim() === "" ? [] : itemsOf(r.stdout), theme: JSON.parse(read(dir, "theme.json")) as R, report: read(dir, "migrate-report.md") };
};

describe("1. breakpoints (Q1229, Q1265, Q1266)", () => {
  it("a map of names to px is the same map, and a `when`/`at` written from 0.1's responsive entries reads it; the theme builds clean", async () => {
    const r = migrate({
      breakpoints: { sm: 640, md: 768, lg: 1024 },
      colors: { ink: "#000000" },
      layout: { spacing: { base: 4, responsive: [{ breakpoint: "md", query: "min", base: 8 }] } },
      components: { recipes: { card: { root: { css: { display: "block" }, responsive: [{ breakpoint: "lg", query: "min", css: { gap: "4px" } }] } } } },
    });
    expect(r.raw["breakpoints"]).toEqual({ sm: 640, md: 768, lg: 1024 });
    expect(r.items.filter((i) => i.kind === "unmigrated")).toEqual([]);
    expect(((r.raw["layout"] as R).spacing as R).when).toEqual([{ if: { at: "md" }, value: 8 }]);
    expect(((r.raw["components"] as R).card as R).when[0].if.at).toBe("lg");
    const b = await built(r.raw);
    expect(problems(b, "error")).toEqual([]);
    expect(problems(b, "warning")).toEqual([]);
    expect(Object.fromEntries(Object.entries(manifestOf(b).breakpoints).map(([k, v]) => [k, v.px]))).toEqual({ sm: 640, md: 768, lg: 1024 });
  });

  for (const unit of ["px", "em", "rem"]) {
    it(`media.unit ${JSON.stringify(unit)}: every declaration holds in the window 0.1 printed it in, read from the CSS 0.1 and 0.2 print (media queries and container queries)`, async () => {
      const dir = project("media-unit.config.ts");
      const run = cli(dir, "c.config.ts", { MEDIA_UNIT: unit });
      expect(run.status, run.stderr + run.stdout).toBe(0);
      const theme = JSON.parse(read(dir, "theme.json")) as R;
      // 0.1's px is the default: no queryUnit is written
      expect(theme["queryUnit"]).toBe(unit === "px" ? undefined : unit);
      const sheet = await cssOf(theme);
      // the unit is the one the config asked for in the media queries, and px in the container queries (0.1 printed them in the unit)
      if (unit !== "px") expect(sheet).toMatch(new RegExp(`@media \\(width >= 36${unit === "em" ? "em" : "rem"}\\)`));
      expect(sheet).toContain("@container df-card (width >= 440px)");
      expectSameWindows((golden[unit] as { css: string }).css, sheet, theme);
      // the container's thresholds are the same widths, and the em/rem item is a done line, not a decision
      const mine = at(itemsOf(run.stdout), "containers").filter((i) => i.what.includes("thresholds"));
      expect(mine.map((i) => i.kind)).toEqual(unit === "px" ? [] : ["done"]);
    });
  }

  it("a media.baseFontSize that is not 16 is a listed config item (em and rem queries are at 16px in 0.2), and none is listed when it is not set", () => {
    const dir = project("media-unit.config.ts");
    const listed = at(itemsOf(cli(dir, "c.config.ts", { MEDIA_UNIT: "em", BASE: "20" }).stdout), "queryUnit");
    expect(listed.some((i) => i.kind === "config" && JSON.stringify(i).includes("media.baseFontSize was 20"))).toBe(true);
    expect(at(itemsOf(cli(project("media-unit.config.ts"), "c.config.ts", { MEDIA_UNIT: "em" }).stdout), "queryUnit").filter((i) => i.kind === "config")).toEqual([]);
  });

  it("the pair queryUnit and rootSize: a rootSize never moves a query (0.2 reads the browser's 16px)", async () => {
    const b = await built({ format: 2, breakpoints: { md: 768 }, queryUnit: "em", rootSize: 10, colors: { ink: "#000000" } });
    expect(manifestOf(b).breakpoints["md"]!.query).toBe("(width >= 48em)");
  });

  it("no breakpoints written, and an entry names one: 0.1's default widths are written (not 0.2's starter set), so every query prints the window 0.1 printed, xs and the last breakpoint's exact window too", async () => {
    const old = fixture("media-defaults.json");
    const r = migrate(old);
    expect(r.raw["breakpoints"]).toEqual({ sm: 576, md: 768, lg: 992, xl: 1280 });
    expect(r.items.filter((i) => i.path === "breakpoints").map((i) => i.kind)).toEqual(["done"]);
    expect(r.items.filter((i) => i.path === "breakpoints")[0]!.fix).toContain("delete breakpoints to adopt 0.2's starter set (sm 640, md 768, lg 1024, xl 1280, 2xl 1536)");
    expect(r.items.filter((i) => i.kind === "config" || i.kind === "unmigrated" || i.kind === "dropped")).toEqual([]);
    expect(Object.keys(golden["defaultBreakpoints"])).toEqual(["xs", "sm", "md", "lg", "xl"]);
    expect(Object.entries(golden["defaultBreakpoints"]).filter(([, w]) => w !== 0)).toEqual(Object.entries(r.raw["breakpoints"] as R));
    const b = await built(r.raw);
    expect(problems(b, "error")).toEqual([]);
    expect(problems(b, "warning")).toEqual([]);
    expectSameWindows((golden["media-defaults"] as { css: string }).css, await cssOf(r.raw), r.raw);
  });

  it("no breakpoints written, and a theme that names none: nothing is written and no item", () => {
    const r = migrate({ colors: { ink: "#000000" } });
    expect(r.items.filter((i) => i.path === "breakpoints")).toEqual([]);
    expect(r.raw["breakpoints"]).toBeUndefined();
  });

  it("xs: 0 is never written, and each entry on it is rewritten to the window 0.1 printed: its own window and a max are { max: <next> }, a min is the base (one theme, three entries; the explicit widths and the default ones)", async () => {
    for (const [name, widths] of [["media-zero", { sm: 600, md: 900, lg: 1200, xl: 1500 }], ["media-defaults", { sm: 576, md: 768, lg: 992, xl: 1280 }]] as const) {
      const r = migrate(fixture(`${name}.json`));
      expect(r.raw["breakpoints"], name).toEqual(widths);
      const when = ((r.raw["components"] as R).card as R).when as R[];
      // exact and max: below sm; min: no condition, the setting is in the base
      for (const prop of ["columnGap", "marginBottom"]) expect(when.find((e) => e.css?.[prop] !== undefined)?.if, `${name} ${prop}`).toEqual({ at: { max: "sm" } });
      expect(when.some((e) => e.css?.rowGap !== undefined), name).toBe(false);
      expect(((r.raw["components"] as R).card as R).css.rowGap, name).toBe("6px");
      expect(at(r.items, "breakpoints.xs").map((i) => i.kind), name).toEqual(["done"]);
      expect(r.items.filter((i) => i.kind === "config"), name).toEqual([]);
      const b = await built(r.raw);
      expect(problems(b, "error"), name).toEqual([]);
      expect(problems(b, "warning"), name).toEqual([]);
      // 0.1's own print of the three windows, parsed: below sm, every width (the zero-width min), below sm
      const sheet = await cssOf(r.raw);
      expectSameWindows((golden[name] as { css: string }).css, sheet, r.raw);
      for (const decl of ["column-gap: 5px", "margin-bottom: 7px"]) expect([...windowsOf(sheet).get(decl)!], decl).toEqual([`media [0, ${name === "media-zero" ? 600 : 576})`]);
      expect([...windowsOf(sheet).get("row-gap: 6px")!]).toEqual(["base"]);
    }
  });

  it("an entry on xs through the command: no build warning, no check line (xs is not written)", () => {
    const dir = project(undefined, { "t.json": JSON.stringify(fixture("media-defaults.json")) });
    const r = cli(dir, "t.json");
    expect(r.status, r.stderr + r.stdout).toBe(0);
    // (the per-part line of what the winner comparison skips, `at` entries among them, is not about xs)
    expect(itemsOf(r.stdout).filter((i) => i.kind === "check" && !i.what.includes("not compared"))).toEqual([]);
  });

  it("a token's responsive entry on xs (its own window or a max) is `{ max: <next> }`; a min on xs has no `when` form and stays listed", () => {
    const own = migrate({ breakpoints: { xs: 0, sm: 576 }, colors: { ink: "#000000" }, layout: { spacing: { base: 4, variants: { sm: 2 }, responsive: [{ breakpoint: "xs", base: 2 }] } } });
    expect(((own.raw["layout"] as R).spacing as R).when).toEqual([{ if: { at: { max: "sm" } }, value: 2 }]);
    const min = migrate({ breakpoints: { xs: 0, sm: 576 }, colors: { ink: "#000000" }, layout: { spacing: { base: 4, variants: { sm: 2 }, responsive: [{ breakpoint: "xs", query: "min", base: 2 }] } } });
    expect(min.items.some((i) => i.kind === "unmigrated" && i.path.startsWith("layout.spacing"))).toBe(true);
  });

  it("the layout fixture: breakpoints written, xs: 0 not (it was 220b's only build warning), the check and the token windows read them", async () => {
    const r = migrate(fixture("layout.json"));
    expect(r.raw["breakpoints"]).toEqual({ sm: 576, md: 768, lg: 1024, xl: 1280 });
    expect(r.items.filter((i) => i.kind === "unmigrated")).toEqual([]);
    expect(at(r.items, "breakpoints.xs").map((i) => i.kind)).toEqual(["done"]);
    expect(problems(await built(r.raw), "warning")).toEqual([]);
  });

  it("a breakpoint that is not a number is kept as written (a length string is 0.2's own form)", () => {
    const r = migrate({ breakpoints: { sm: 576, wide: "90rem" }, colors: { ink: "#000000" } });
    expect(r.raw["breakpoints"]).toEqual({ sm: 576, wide: "90rem" });
  });

  it("`theme.media` is code, not theme: one call-site item naming 0.2's generated helper when a target is styled-components, else nothing", () => {
    const sc = go({ SCHEMES: JSON.stringify([{ use: "styled-components" }, { use: "css" }]) });
    const calls = sc.items.filter((i) => i.kind === "call-site" && i.path === "theme.media");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.fix).toContain("import media from the generated theme file and call media.up(name)");
    expect(calls[0]!.fix).toContain("media.only(name)");
    expect(calls[0]!.fix).not.toContain("examples");
    expect(calls[0]!.entries).toEqual(["target 0 (t0, styled-components)"]);
    expect(go({ SCHEMES: JSON.stringify([{ use: "css" }]) }).items.filter((i) => i.path === "theme.media")).toEqual([]);
  });
});

describe("2. containers (Q1230)", () => {
  const raw = (): R => fixture("media.json");

  it("a container with type and sizes is the 0.2 declaration, the same keys and widths", () => {
    const r = migrate(raw());
    expect(r.raw["containers"]).toEqual({ card: { sizes: { sm: 280, md: 440, lg: 640 } }, mainNav: { type: "size", sizes: { sm: 100, md: 200 } } });
    expect(r.items.filter((i) => i.kind === "unmigrated")).toEqual([]);
  });

  it("a part's container override is `if.container` in its `when`: the size and up by default (0.1's), `max` up to the next size, `exact` the size's own range; the theme builds", async () => {
    const r = migrate(raw());
    const when = ((r.raw["components"] as R).card as R).when.filter((e: R) => e.if.container !== undefined).map((e: R) => e.if.container);
    expect(when).toEqual([{ card: "md" }, { card: { max: "md" } }, { card: { only: "md" } }]);
    expect(((r.raw["components"] as R).nav as R).when[0].if.container).toEqual({ mainNav: "sm" });
    const b = await built(r.raw);
    expect(problems(b, "error")).toEqual([]);
  });

  it("the thresholds are 0.1's: each container declaration holds in the width 0.1 printed, read from the CSS of both", async () => {
    const migrated = migrate(raw()).raw;
    const sheet = await cssOf(migrated);
    const was = windowsOf((golden["px"] as { css: string }).css);
    const containers = [...was].filter(([, ws]) => [...ws].some((w) => w.startsWith("container")));
    expect(containers.length).toBe(4);
    expect(containers.map(([d]) => d)).toEqual(expect.arrayContaining(["display: grid", "gap: 1px", "margin: 0", "color: red"]));
    expectSameWindows((golden["px"] as { css: string }).css, sheet, migrated);
  });

  it("a plain theme with no config: the anchor classes and container names 0.2 prints are the rename items, each pair read from 0.1's print and 0.2's print", async () => {
    const dir = project(undefined, { "t.json": JSON.stringify(raw()) });
    const run = cli(dir, "t.json");
    expect(run.status, run.stderr + run.stdout).toBe(0);
    const items = itemsOf(run.stdout);
    // the package name acme-web gives the prefix acme (0.1's default prefix was dt)
    const sheet = await cssOf(JSON.parse(read(dir, "theme.json")), "acme");
    const nowAnchors = [...sheet.matchAll(/^\s*\.(acme-cq-[\w-]+) \{/gm)].map((m) => m[1]!);
    const nowNames = [...sheet.matchAll(/container: ([\w-]+) \//g)].map((m) => m[1]!);
    expect(nowAnchors).toEqual(["acme-cq-card", "acme-cq-main-nav"]);
    expect(nowNames).toEqual(["acme-card", "acme-main-nav"]);
    const wasAnchors = (golden["px"] as { anchors: string[] }).anchors.map((a) => a.replace(/^df-/, "dt-"));
    const mine = at(items, "containers").filter((i) => i.kind === "rename");
    expect(mine.map((i) => i.entries)).toEqual([wasAnchors.map((w, k) => `.${w} → .${nowAnchors[k]}`), (golden["px"] as { containerNames: string[] }).containerNames.map((w, k) => `${w} → ${nowNames[k]}`)]);
    expect(mine[1]!.what).toContain("@container <name> (...)");
  });

  it("with a config, the anchor names use the config's prefix, and a classPrefix of its own is named: .ui-cq-card becomes .df-cq-card (0.1's classPrefix read from its print)", async () => {
    const x = go({ ...{ SCHEMES: JSON.stringify([{ use: "css", options: { classPrefix: "ui" } }]) }, CONTAINERS: "1" });
    expect(x.r.status, x.r.stderr + x.r.stdout).toBe(0);
    const anchors = at(x.items, "containers").find((i) => i.kind === "rename" && i.what.includes("anchor class"))!;
    const old = (golden["classPrefix"] as { anchors: string[] }).anchors;
    expect(old).toEqual(["ui-cq-card", "ui-cq-mainnav"]);
    expect(anchors.entries).toEqual([".ui-cq-card → .df-cq-card", ".ui-cq-mainnav → .df-cq-main-nav"]);
    expect(anchors.what).toContain('0.1\'s classPrefix was "ui", 0.2\'s prefix is "df"');
    expect(at(x.items, "containers").some((i) => i.kind === "rename" && i.entries[0] === "card → df-card")).toBe(true);
  });

  it("when only the case differs (a camelCase container) the anchor item lists that container alone", () => {
    const x = go({ SCHEMES: JSON.stringify([{ use: "css" }]), CONTAINERS: "1" });
    const anchors = at(x.items, "containers").find((i) => i.kind === "rename" && i.what.includes("anchor class"))!;
    expect(anchors.entries).toEqual([`.${(golden["px"] as { anchors: string[] }).anchors[1]} → .df-cq-main-nav`]);
  });

  it("a container entry the theme's containers do not declare, or a max on the widest size, is left out and listed with its fix", () => {
    const r = migrate({
      containers: { card: { sizes: { sm: 280, md: 440 } } },
      colors: { ink: "#000000" },
      components: { recipes: { card: { root: { css: { display: "block" }, responsive: [{ container: "nope", size: "md", css: { gap: "1px" } }, { container: "card", size: "lg", css: { gap: "2px" } }, { container: "card", size: "md", query: "max", css: { gap: "3px" } }] } } } },
    });
    const list = r.items.filter((i) => i.kind === "unmigrated" && i.path.startsWith("components.card"));
    expect(list).toHaveLength(3);
    expect(list.every((i) => i.what.includes("container condition") && i.fix.length > 0)).toBe(true);
  });

  it("a container entry written beside a breakpoint reads both (`at` and `container` in one condition)", () => {
    const r = migrate({
      breakpoints: { md: 768 },
      containers: { card: { sizes: { sm: 280, md: 440 } } },
      colors: { ink: "#000000" },
      components: { recipes: { card: { root: { css: { display: "block" }, responsive: [{ breakpoint: "md", query: "min", container: "card", size: "sm", css: { gap: "1px" } }] } } } },
    });
    expect(((r.raw["components"] as R).card as R).when[0].if).toEqual({ at: "md", container: { card: "sm" } });
  });

  it("a theme with containers needs no option for the anchors (0.1's `containers: true` is a utilities option, step 222's): the migrated theme prints each anchor class", async () => {
    const r = migrate(raw());
    expect(r.items.filter((i) => i.kind === "unmigrated" && i.path.startsWith("containers"))).toEqual([]);
    const sheet = await cssOf(r.raw);
    expect(sheet).toContain(".df-cq-card {");
    expect(sheet).toContain(".df-cq-main-nav {");
    expect(migrate({ colors: { ink: "#000000" } }).items.filter((i) => i.path === "containers")).toEqual([]);
  });
});

describe("3. the colour-scheme options (Q1230, Q1268)", () => {
  /** The items of the theme mode's binding (the attribute's rename item is `3b`'s). */
  const binding = (items: ReportItem[]): ReportItem[] => at(items, "modes.theme").filter((i) => i.kind !== "rename");
  const SCHEMES = (...targets: { use: "css" | "styled-components"; options?: R }[]): Record<string, string> => ({ SCHEMES: JSON.stringify(targets) });

  it("a css target with colorScheme light-dark follows the OS in 0.1 as 0.2 does by default: nothing is written, one done line, and the mode's check line (a third value has no scheme) is in the report from the trial build", () => {
    const x = go({ ...SCHEMES({ use: "css", options: { colorScheme: "light-dark" } }), THIRD: "1" });
    expect(x.theme["modes"]).toBeUndefined();
    const done = binding(x.items).find((i) => i.kind === "done")!;
    expect(done.what).toContain("data-df-theme");
    expect(done.what).toContain("nothing is written");
    expect(done.entries[0]).toContain('colorScheme "light-dark"');
    expect(done.entries[0]).toContain("0.2 prints no light-dark()");
    // the trial build's own mode message, not a copy
    expect(x.items.find((i) => i.kind === "check" && i.path === "modes.theme")!.what).toContain('"dim" has none');
    expect(x.report).toContain("the theme mode needs scheme");
    expect(x.r.status).toBe(1);
  });

  it("a css target with colorScheme light-dark and exactly light and dark builds clean", () => {
    const x = go(SCHEMES({ use: "css", options: { colorScheme: "light-dark" } }));
    expect(x.r.status, x.r.stderr).toBe(0);
    expect(x.items.filter((i) => i.kind === "check")).toEqual([]);
  });

  it("a styled-components target with scheme attribute: bind: false (the OS is not followed, as 0.1's attribute-only recipes and GlobalStyle token variables did), and the built CSS has no OS block", async () => {
    const x = go(SCHEMES({ use: "styled-components", options: { scheme: "attribute" } }));
    expect(x.theme["modes"]).toEqual({ theme: { bind: false } });
    expect(JSON.stringify(x.theme)).not.toContain("prefers-color-scheme");
    const mine = binding(x.items);
    expect(mine.map((i) => i.kind)).toEqual(["adapter"]);
    expect(mine[0]!.what).toContain("attribute-only");
    expect(mine[0]!.entries[0]).toContain('scheme "attribute"');
    expect(mine[0]!.entries[0]).toContain("GlobalStyle");
    // built: with bind: false the OS binding is gone; the same theme without it has it
    const off = await cssOf(x.theme);
    expect(off).not.toContain("prefers-color-scheme");
    expect(off).toContain('[data-df-theme="dark"]');
    const { modes: _modes, ...unbound } = x.theme;
    expect(await cssOf(unbound)).toContain("@media (prefers-color-scheme: dark)");
  });

  it("scheme media and both follow the OS in 0.1: nothing is written (an attribute now works with media, which 0.1's media-only recipes ignored), one done line", () => {
    for (const scheme of ["media", "both"]) {
      const x = go(SCHEMES({ use: "styled-components", options: { scheme } }));
      expect(x.theme["modes"], scheme).toBeUndefined();
      expect(binding(x.items).map((i) => i.kind), scheme).toEqual(["done"]);
    }
  });

  it("a css target with no option (0.1's default blocks: the OS and the attribute) writes nothing; colorScheme blocks is a done line", () => {
    const none = go(SCHEMES({ use: "css" }));
    expect(none.theme["modes"]).toBeUndefined();
    expect(binding(none.items)).toEqual([]);
    const blocks = go(SCHEMES({ use: "css", options: { colorScheme: "blocks" } }));
    expect(blocks.theme["modes"]).toBeUndefined();
    expect(blocks.items.some((i) => i.kind === "done" && i.entries.some((e) => e.startsWith('colorScheme: "blocks"')))).toBe(true);
  });

  it("targets that disagree: one item, nothing written (0.2 has one theme mode for every output)", () => {
    const x = go(SCHEMES({ use: "css", options: { colorScheme: "light-dark" } }, { use: "styled-components", options: { scheme: "attribute" } }));
    expect(x.theme["modes"]).toBeUndefined();
    const mine = binding(x.items);
    expect(mine.map((i) => i.kind)).toEqual(["adapter"]);
    expect(mine[0]!.what).toContain("disagree");
    expect(mine[0]!.entries).toHaveLength(2);
    // an attribute-only target next to one with no option disagrees too
    expect(binding(go(SCHEMES({ use: "css" }, { use: "styled-components", options: { scheme: "attribute" } })).items).map((i) => i.kind)).toEqual(["adapter"]);
  });

  it("a theme that uses no theme mode has nothing to bind: a done line, nothing written, no attribute item", () => {
    const x = go({ ...SCHEMES({ use: "css", options: { colorScheme: "light-dark" } }), NO_THEME_MODE: "1" });
    expect(x.theme["modes"]).toBeUndefined();
    expect(binding(x.items).map((i) => i.kind)).toEqual(["done"]);
    expect(binding(x.items)[0]!.what).toContain("no theme mode");
  });

  it("0.2 binds the theme mode to the OS with no setting: the migrated theme with and without the written bind builds the same model", async () => {
    const colors = { surface: { base: "#ffffff", modes: { theme: { dark: "#111827" } } } };
    const a = await built({ format: 2, colors });
    const b = await built({ format: 2, modes: { theme: { bind: { dark: "(prefers-color-scheme: dark)" } } }, colors });
    expect(JSON.stringify((b.model as R).context.modes)).toBe(JSON.stringify((a.model as R).context.modes));
  });
});

describe("3b. the mode attributes (Q1267)", () => {
  const modes = (): R => fixture("media-modes.json");
  const attrsOf = (sheet: string): string[] => [...new Set([...sheet.matchAll(/\[(data-[\w-]+)="/g)].map((m) => m[1]!))];

  it("a plain theme with no config: one rename item per mode, from 0.1's print to 0.2's, with the prefix the build will use (the package's)", async () => {
    const dir = project(undefined, { "t.json": JSON.stringify(modes()) });
    const run = cli(dir, "t.json");
    expect(run.status, run.stderr + run.stdout).toBe(0);
    const items = itemsOf(run.stdout).filter((i) => i.kind === "rename" && i.path.startsWith("modes."));
    const was = (golden["modes"] as { attributes: string[] }).attributes;
    const now = attrsOf(await cssOf(JSON.parse(read(dir, "theme.json")), "acme"));
    expect(was).toEqual(["data-theme", "data-density"]);
    expect(now).toEqual(["data-acme-theme", "data-acme-density"]);
    // the report orders its items by path
    const byPath = Object.fromEntries(items.map((i) => [i.path, i]));
    expect(Object.keys(byPath).sort()).toEqual(["modes.density", "modes.theme"]);
    expect(byPath["modes.theme"]!.entries).toEqual([`[${was[0]}="<value>"] → [${now[0]}="<value>"]`]);
    expect(byPath["modes.density"]!.entries).toEqual([`[${was[1]}="<value>"] → [${now[1]}="<value>"]`]);
    expect(byPath["modes.theme"]!.what).toContain("data-theme in 0.1 and is data-acme-theme in 0.2");
  });

  it("a config with a modePrefix: the 0.1 attribute is data-<modePrefix>-<mode>, read from 0.1's print; a modePrefix equal to the new prefix lists nothing", () => {
    const wasPrefixed = (golden["modes"] as { withModePrefix: string[] }).withModePrefix;
    expect(wasPrefixed).toEqual(["data-app-theme", "data-app-density"]);
    const dir = project("scheme.config.ts", {});
    const run = cli(dir, "c.config.ts", { SCHEMES: JSON.stringify([{ use: "css", options: { modePrefix: "app" } }]) });
    const items = itemsOf(run.stdout).filter((i) => i.kind === "rename" && i.path.startsWith("modes."));
    expect(items.map((i) => i.entries[0])).toEqual([`[${wasPrefixed[0]}="<value>"] → [data-df-theme="<value>"]`]);
    const same = cli(project("scheme.config.ts"), "c.config.ts", { SCHEMES: JSON.stringify([{ use: "css", options: { modePrefix: "df" } }]) });
    expect(itemsOf(same.stdout).filter((i) => i.kind === "rename" && i.path.startsWith("modes."))).toEqual([]);
  });

  it("a theme that uses no mode lists none", () => {
    const dir = project(undefined, { "t.json": JSON.stringify({ colors: { ink: "#000000" } }) });
    expect(itemsOf(cli(dir, "t.json").stdout).filter((i) => i.path.startsWith("modes."))).toEqual([]);
  });
});

describe("4. every fixture", () => {
  // the 0.1 themes in fixtures/0.1 (the others are axis maps and goldens)
  const NOT_THEMES = ["axes-rules.json", "components.axes.json", "golden-0.1.json", "layout-0.1.json", "layout-keys.json", "media-0.1.json"];
  const themes = readdirSync(FIXTURES).filter((f) => f.endsWith(".json") && !NOT_THEMES.includes(f));

  it("has the themes it should", () => {
    expect(themes).toEqual(expect.arrayContaining(["layout.json", "media.json", "reactSc.json", "responsiveComponents.json", "statesTheme.json", "values-modes.json", "values-tokens.json", "components.json"]));
  });

  it("no theme has an `unmigrated` item for breakpoints or containers", () => {
    for (const f of themes) {
      const r = migrate(fixture(f));
      expect(r.items.filter((i) => i.kind === "unmigrated" && /^(breakpoints|containers)(\.|$)/.test(i.path)).map((i) => `${f}: ${i.path}`), f).toEqual([]);
    }
  });

  it("each theme that has breakpoints or containers builds with the keys it wrote, and no build message is about them", async () => {
    for (const f of themes) {
      const old = fixture(f);
      if (old["breakpoints"] === undefined && old["containers"] === undefined) continue;
      const b = await built(migrate(old).raw);
      expect(b.messages.filter((m) => /^(breakpoints|containers)(\.|$)/.test(m.path)).map((m) => `${f}: ${m.code} ${m.path}`), f).toEqual([]);
    }
  });
});
