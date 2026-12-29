// Step 222 (M1.T7.S15): `extendTheme(parent, ...patches)` is a child with `extends`, a child's `null` on a recipe variant is `null` on the axis value, 0.1's `utilities` is 0.2's block, and the `override` call sites
// have rows. The TS inputs are read by the built bin (Node's own loader, as the module hook needs), like the config tests; the written theme is read by core's own `build` over the migrated parent.
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { resolve } from "@refractkit/core/query";
import { CALL_SITE_ROWS, callSitesIn, migrate } from "../src/index.ts";
import type { ReportItem } from "../src/index.ts";

const HERE = `${__dirname}/`;
const PKG = join(HERE, "..");
const FIX = join(HERE, "fixtures/0.1/children");
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** A project folder with the named fixtures copied in (and the extra files written), core linked so the TS inputs load. */
function project(files: readonly string[], extra: Record<string, string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), "refract-migrate-children-"));
  made.push(dir);
  for (const f of files) cpSync(join(FIX, f), join(dir, f));
  for (const [name, text] of Object.entries(extra)) writeFileSync(join(dir, name), text);
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "acme-web", type: "module" }));
  mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
  cpSync(join(PKG, "node_modules", "@refractkit", "core"), join(dir, "node_modules", "@theme-registry", "refract"), { recursive: true, dereference: false, verbatimSymlinks: true });
  return dir;
}
const run = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [join(PKG, "dist/bin.cjs"), "migrate", "--json", ...args], { cwd, encoding: "utf8" });
const read = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
const json = (dir: string, f: string): Dict => JSON.parse(read(dir, f)) as Dict;
const itemsOf = (stdout: string): ReportItem[] => (JSON.parse(stdout) as { result: { items: ReportItem[] } }).result.items;
const ok = (r: { status: number | null; stderr: string; stdout: string }, code = 0): void => expect(r.status, r.stderr + r.stdout).toBe(code);
/** The migrated 0.2 parent as a module (a child's `extends` reads a module's default export). */
const migratedParent = (): string => `export default ${JSON.stringify(migrate(JSON.parse(readFileSync(join(FIX, "parent.0.1.json"), "utf8")) as unknown, { axes: JSON.parse(readFileSync(join(FIX, "parent.axes.json"), "utf8")) as never }).raw)};\n`;
/** What migrate writes for a parent: a default export only (a child's `import { base }` must still load it). */
const base02 = `export default { format: 2, colors: { brand: { ladder: "#6d28d9" }, ink: "#111111" } };\n`;
const errors = async (raw: unknown, file: string, parent: unknown): Promise<string[]> => {
  const r = await build(raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [], file, load: async () => ({ theme: parent, format: "json" }) } as never);
  return r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`);
};
/** The model core builds from a child over its parent. */
const modelOf = async (raw: unknown, file: string, parent: unknown) => (await build(raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [], file, load: async () => ({ theme: parent, format: "json" }) } as never)).model as unknown as { rules: { condition: Dict }[] };
const MID = `import { extendTheme } from "@theme-registry/refract";\nimport base from "./base.ts";\nexport const mid = extendTheme(base, { colors: { ink: "#333333" } });\n`;

describe("1. extendTheme is a child with extends, the parent found by identity (Q1231, Q1270)", () => {
  it("the parent is the specifier of the imported name, written from the new file; the base exports only its default, as migrate's own output does", () => {
    const dir = project(["child-colour.ts"], { "base.ts": base02 });
    const r = run(dir, "child-colour.ts");
    ok(r);
    expect(json(dir, "theme.json")).toEqual({ format: 2, extends: "./base.ts", colors: { brand: "#e8590c" } });
    expect(Object.keys(json(dir, "theme.json")).slice(0, 2)).toEqual(["format", "extends"]);
    // the child writes no breakpoints of its own: the parent's are the ones it reads
    expect(json(dir, "theme.json")["breakpoints"]).toBeUndefined();
  });

  it("an output in another folder names the parent from there; several patches merge in order with 0.1's rules, a later null stays for a key the parent has", () => {
    const dir = project(["child-chain.ts"], { "base.ts": base02 });
    ok(run(dir, "child-chain.ts", "--out", "out/theme.json"));
    expect(json(dir, "out/theme.json")).toEqual({ format: 2, extends: "../base.ts", colors: { ink: "#222222", muted: "#999999", brand: null } });
  });

  it("a leaf over a mid file extends the mid and writes only its own patches; the nested call in one file extends the root with both", () => {
    const base01 = `export const base = { colors: { ink: "#111111" } };\nexport default base;\n`;
    const dir = project([], { "base.ts": base01, "mid.ts": MID, "chain.ts": `import { extendTheme } from "@theme-registry/refract";\nimport { mid } from "./mid.ts";\nexport default extendTheme(mid, { colors: { muted: "#999999" } });\n`, "nested.ts": `import { extendTheme } from "@theme-registry/refract";\nimport base from "./base.ts";\nexport default extendTheme(extendTheme(base, { colors: { ink: "#444444" } }), { colors: { muted: "#999999" } });\n` });
    const r = run(dir, "chain.ts", "--out", "chain.json");
    ok(r);
    // the mid's own patch (ink) is the mid file's, not the leaf's (child-themes/09)
    expect(json(dir, "chain.json")).toEqual({ format: 2, extends: "./mid.ts", colors: { muted: "#999999" } });
    ok(run(dir, "nested.ts", "--out", "nested.json", "--force"));
    expect(json(dir, "nested.json")).toEqual({ format: 2, extends: "./base.ts", colors: { ink: "#444444", muted: "#999999" } });
  });

  it("the exported call is the theme: another extendTheme call earlier in the file does not name the parent", () => {
    const dir = project([], { "base.ts": base02, "other.ts": `export default { format: 2, colors: { x: "#000000" } };\n`, "two.ts": `import { extendTheme } from "@theme-registry/refract";\nimport other from "./other.ts";\nimport base from "./base.ts";\nexport const night = extendTheme(other, { colors: { x: "#111111" } });\nexport default extendTheme(base, { colors: { ink: "#222222" } });\n` });
    ok(run(dir, "two.ts"));
    expect(json(dir, "theme.json")).toEqual({ format: 2, extends: "./base.ts", colors: { ink: "#222222" } });
  });

  it("a spread of the result keeps the tag, and a build config's raw: extendTheme(...) is a child too", () => {
    const dir = project([], {
      "base.ts": base02,
      "spread.ts": `import { extendTheme } from "@theme-registry/refract";\nimport base from "./base.ts";\nexport default { ...extendTheme(base, { colors: { ink: "#555555" } }), breakpoints: { md: 800 } };\n`,
      "cfg.ts": `import { extendTheme } from "@theme-registry/refract";\nimport base from "./base.ts";\nexport default { raw: extendTheme(base, { colors: { ink: "#666666" } }), targets: [] };\n`,
    });
    ok(run(dir, "spread.ts", "--out", "spread.json"));
    expect(json(dir, "spread.json")).toEqual({ format: 2, extends: "./base.ts", colors: { ink: "#555555" }, breakpoints: { md: 800 } });
    expect(read(dir, "spread.json")).not.toContain("__refractMigrateChild");
    const c = run(dir, "cfg.ts", "--out", "cfg.json", "--force");
    expect(c.status, c.stderr + c.stdout).toBe(0);
    expect(json(dir, "cfg.json")).toEqual({ format: 2, extends: "./base.ts", colors: { ink: "#666666" } });
  });

  it("a parent no import names (a local object, an expression) is 0.1's own merge, written as a theme of its own with one done item and no placeholder", () => {
    const dir = project(["child-expression.ts"]);
    const r = run(dir, "child-expression.ts");
    ok(r);
    expect(json(dir, "theme.json")).toEqual({ format: 2, colors: { ink: "#222222" } });
    expect(read(dir, "theme.json")).not.toContain("<fill in>");
    const its = itemsOf(r.stdout).filter((i) => i.kind === "done" && i.what.includes("named by no import"));
    expect(its).toHaveLength(1);
  });

  it("a parent that is still a 0.1 theme is read and migrated in memory: the theme is checked against it, and one done line says so", () => {
    const dir = project(["child-v1.ts"], { "old.ts": `export default { colors: { ink: "#111111" } };\n` });
    const r = run(dir, "child-v1.ts");
    ok(r);
    expect(json(dir, "theme.json")["extends"]).toBe("./old.ts");
    expect(itemsOf(r.stdout).filter((i) => i.kind === "done" && /migrated in memory/.test(i.what))).toHaveLength(1);
    expect(itemsOf(r.stdout).filter((i) => i.what.includes("was not checked"))).toEqual([]);
    // no machine path in the report
    expect(read(dir, "migrate-report.md")).not.toContain(dir);
  });

  it("a theme that cannot be checked (the parent is a 0.2 object no import names, and no --parent) exits 1, and the first line says so", () => {
    const dir = project([], { "c.ts": `import { extendTheme } from "@theme-registry/refract";\nconst parent = { format: 2, colors: { ink: "#111111" } };\nexport default extendTheme(parent, { colors: { ink: "#222222" } });\n` });
    const r = spawnSync(process.execPath, [join(PKG, "dist/bin.cjs"), "migrate", "c.ts"], { cwd: dir, encoding: "utf8" });
    expect(r.status, r.stderr + r.stdout).toBe(1);
    expect(r.stdout.split("\n")[0]).toMatch(/^the written theme was not checked: its parent/);
  });

  it("the stand-in does not throw any more, and 0.1's own file loads as data when it is not a child", () => {
    const dir = project([], { "plain.ts": `import { defineTheme } from "@theme-registry/refract";\nexport default defineTheme({ colors: { ink: "#111111" } });\n` });
    const r = run(dir, "plain.ts");
    ok(r);
    expect(json(dir, "theme.json")["extends"]).toBeUndefined();
  });
});

describe("2. a child's axes come from its parent, and null is a value map's null (Q1232, Q1269)", () => {
  const parentOut = (): Dict => (migrate(JSON.parse(readFileSync(join(FIX, "parent.0.1.json"), "utf8")) as unknown, { axes: JSON.parse(readFileSync(join(FIX, "parent.axes.json"), "utf8")) as never }).raw as Dict);

  it("the parent writes its axis as a value map (size: { $default, md, sm, lg })", () => {
    expect(parentOut()["components"]["button"]["axes"]["size"]).toMatchObject({ $default: "md", md: {}, sm: { css: { padding: "4px" } }, lg: { css: { padding: "12px" } } });
  });

  it("a variant that is null is null at the axis value, with no axis map; the entries reading it are removed and the built manifest has no size=sm", async () => {
    const dir = project(["child-null.ts"], { "parent.ts": migratedParent() });
    const r = run(dir, "child-null.ts");
    ok(r);
    const theme = json(dir, "theme.json");
    expect(theme["extends"]).toBe("./parent.ts");
    expect(theme["colors"]).toEqual({ promo: null });
    expect(theme["components"]["button"]["axes"]).toEqual({ size: { sm: null } });
    // no `remove` entry: core drops what reads size=sm from the null (Q1272)
    expect(theme["components"]["button"]["when"]).toBeUndefined();
    expect(JSON.stringify(theme)).not.toContain("remove");
    const parent = (await import(join(dir, "parent.ts"))) as { default: Dict };
    expect(await errors(theme, join(dir, "theme.json"), parent.default)).toEqual([]);
    const before = JSON.stringify((await modelOf({ format: 2, extends: "./parent.ts" }, join(dir, "x.json"), parent.default)).rules.map((x) => x.condition));
    const after = JSON.stringify((await modelOf(theme, join(dir, "theme.json"), parent.default)).rules.map((x) => x.condition));
    expect(before).toContain('"size":"sm"');
    expect(after).not.toContain('"size":"sm"');
    expect(after).toContain('"size":"lg"');
    // the state of the child reads the alias, declared once in the child
    expect(theme["states"]).toMatchObject({ busy: { members: [{ aria: "busy" }] } });
  });

  it("a changed variant lands on the parent's existing axis value, and the child declares no axis of its own", async () => {
    const dir = project([], { "parent.ts": migratedParent(), "child-var.ts": `import { extendTheme } from "@theme-registry/refract";\nimport parent from "./parent.ts";\nexport default extendTheme(parent, { components: { recipes: { button: { root: { variants: { lg: { css: { padding: "20px" } } } } } } } });\n` });
    ok(run(dir, "child-var.ts"));
    const theme = json(dir, "theme.json");
    // the value's own content: it merges into the parent's value, no `when` entry and no axis of the child's own (Q1274)
    expect(theme["components"]["button"]["axes"]).toEqual({ size: { lg: { css: { padding: "20px" } } } });
    expect(theme["components"]["button"]["when"]).toBeUndefined();
    const parent = (await import(join(dir, "parent.ts"))) as { default: Dict };
    expect(await errors(theme, join(dir, "theme.json"), parent.default)).toEqual([]);
  });

  it("with no parent to read (migrate called on a patch alone) an axis map drafts one of its own, and the on/off axis is a guess, listed", () => {
    const r = migrate({ components: { recipes: { button: { root: { variants: { sm: null } } } } } }, { child: true });
    expect((r.raw as Dict)["components"]["button"]["axes"]).toEqual({ sm: null });
    expect(r.items).toContainEqual(expect.objectContaining({ kind: "axis-guess", what: expect.stringContaining('an on/off axis named "sm"') }));
  });

  it("a null on a variant that is on no axis is listed, not dropped", () => {
    const r = migrate({ components: { recipes: { button: { root: { variants: { sm: null } } } } } }, { child: true, axes: { button: { root: "root" } } });
    expect(r.items).toContainEqual(expect.objectContaining({ kind: "unmigrated", what: expect.stringContaining("null removes the variant sm of root") }));
  });
});

describe("3. null at any level has its 0.2 path, or an item (B3)", () => {
  const PARENT = { format: 2, components: { card: { css: { padding: "8px" } }, button: { parts: { root: { css: { color: "red" }, states: { hover: { css: { color: "blue" } } } }, icon: { css: { width: "1em" } } } } } };
  const child = (recipes: Dict, parent?: Dict) => migrate({ components: { recipes } }, { child: true, ...(parent !== undefined && { parent }) });
  it("a component and a part are null at their paths; a part's css is null declaration by declaration, the parent's own", () => {
    const r = child({ card: null, button: { root: { css: null }, icon: null } }, PARENT);
    expect((r.raw as Dict)["components"]["card"]).toBeNull();
    expect((r.raw as Dict)["components"]["button"]["parts"]["icon"]).toBeNull();
    expect((r.raw as Dict)["components"]["button"]["parts"]["root"]["css"]).toEqual({ color: null });
  });
  it("a recipe of a domain is null at its mixin, and a colour's variant at the colour's child", () => {
    const t = migrate({ typography: { recipes: { heading: null, body: { h1: null } } }, colors: { brand: { base: "#e8590c", variants: { soft: null } } } }, { child: true });
    expect((t.raw as Dict)["typography"]["mixins"]).toEqual({ heading: null, body: { h1: null } });
    expect((t.raw as Dict)["colors"]["brand"]["soft"]).toBeNull();
  });
  it("a null with no 0.2 path (states: null is not accepted by core, pseudo) is an unmigrated item, never dropped", () => {
    const r = child({ button: { root: { css: { color: "red" }, pseudo: null, states: null } } });
    expect(r.items).toContainEqual(expect.objectContaining({ kind: "unmigrated", what: expect.stringContaining("null removes pseudo of root") }));
    expect(r.items).toContainEqual(expect.objectContaining({ kind: "unmigrated", what: expect.stringContaining("null removes states of root") }));
  });
  it("the nulls build over a parent that has them, and what they removed is gone from the built model (the card, the icon part, the root's color)", async () => {
    const r = child({ card: null, button: { root: { css: null }, icon: null } }, PARENT);
    const theme = { ...(r.raw as Dict), extends: "./p.json" };
    expect(await errors(theme, "/x/child.json", PARENT)).toEqual([]);
    const props = async (t: Dict, part: string): Promise<string[]> => {
      const b = await build(t as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [], file: "/x/child.json", load: async () => ({ theme: PARENT, format: "json" }) } as never);
      try {
        return (resolve(b.model as never, part, {} as never) as { property: string }[]).map((x) => x.property).sort();
      } catch {
        return ["<no such part>"];
      }
    };
    expect(await props({ format: 2, extends: "./p.json" }, "card")).toEqual(["paddingBottom", "paddingLeft", "paddingRight", "paddingTop"]);
    expect(await props(theme, "card")).toEqual(["<no such part>"]);
    expect(await props({ format: 2, extends: "./p.json" }, "button.icon")).toContain("width");
    expect(await props(theme, "button.icon")).toEqual(["<no such part>"]);
    expect(await props({ format: 2, extends: "./p.json" }, "button")).toContain("color");
    expect(await props(theme, "button")).not.toContain("color");
  });
});

describe("--parent names the migrated parent (Q1271)", () => {
  it("a migrated parent read through a named import loads; the child extends it and reads its axes", () => {
    // the child imports ./parent.ts: the flag points at the same file, and the theme extends it
    const dir = project(["child-null.ts"], { "parent.ts": migratedParent() });
    const r = run(dir, "child-null.ts", "--parent", "parent.ts");
    ok(r);
    expect(json(dir, "theme.json")["extends"]).toBe("./parent.ts");
    expect(json(dir, "theme.json")["components"]["button"]["axes"]).toEqual({ size: { sm: null } });
  });
  it("a named import of a theme written with only its default export loads (migrate's own output)", () => {
    const dir = project([], { "parent.ts": migratedParent(), "c.ts": `import { extendTheme } from "@theme-registry/refract";\nimport { parent } from "./parent.ts";\nexport default extendTheme(parent, { colors: { ink: "#222222" } });\n` });
    const r = run(dir, "c.ts");
    ok(r);
    expect(json(dir, "theme.json")).toMatchObject({ extends: "./parent.ts", colors: { ink: "#222222" } });
  });
  it("--parent only sets the extends path when the parent is a 0.1 theme: it is migrated in memory, and the theme is checked", () => {
    const dir = project(["child-colour.ts"], { "base.ts": `export default { colors: { ink: "#111111" } };\n`, "elsewhere.json": "{}" });
    const r = run(dir, "child-colour.ts", "--parent", "elsewhere.json");
    expect(r.status, r.stderr).toBe(0);
    expect(json(dir, "theme.json")["extends"]).toBe("./elsewhere.json");
    expect(itemsOf(r.stdout).filter((i) => i.what.includes("was not checked"))).toEqual([]);
    expect(read(dir, "migrate-report.md")).not.toContain(dir);
  });
});

describe("override call sites (Q1232)", () => {
  it("the table has the two rows, with the helper names of brands/08; a call is the scope row when its options have a scope, over several lines too", () => {
    expect(CALL_SITE_ROWS.map((r) => r.id)).toEqual(["override-scope", "override"]);
    expect(callSitesIn("theme.override({ colors: { brand: '#e8590c' } })").map((r) => r.id)).toEqual(["override"]);
    expect(callSitesIn("const t = theme.override(seeds, { scope: '.tenant' });").map((r) => r.id)).toEqual(["override-scope"]);
    expect(callSitesIn("const t = theme.override(\n  { colors: { brand: '#e8590c' } },\n  {\n    scope: '.tenant',\n  },\n);").map((r) => r.id)).toEqual(["override-scope"]);
    expect(callSitesIn("theme.override(\n  seeds,\n)\ntheme.override(a, { scope: 'x' })").map((r) => r.id)).toEqual(["override", "override-scope"]);
    expect(callSitesIn("const x = other.overrides")).toEqual([]);
    // the receiver is a theme: `theme`, or a name ending in `Theme`, on any path; another object's `override` is not a call site (the row says it can miss a theme held under another name)
    expect(callSitesIn("const t = acmeTheme.override({ colors: { ink: '#111' } });").map((r) => r.id)).toEqual(["override"]);
    expect(callSitesIn("this.props.theme.override(seeds, { scope: '.x' })").map((r) => r.id)).toEqual(["override-scope"]);
    expect(callSitesIn("app.override(handler); router.override(route); Object.override(x)")).toEqual([]);
    expect(CALL_SITE_ROWS[0]!.now).toContain("retheme(seeds");
    expect(CALL_SITE_ROWS[1]!.now).toContain("retheme.apply(document, seeds)");
    for (const row of CALL_SITE_ROWS) {
      expect(row.now).toContain("returned a theme object");
      expect(row.fix).toContain("child theme file");
    }
  });
});

describe("the child's report is true (minor 9)", () => {
  const PB = `export default { format: 2, colors: { brand: { ladder: "#6d28d9", text: "#ffffff", dark: "#070c1a" }, ink: "#111111" } };\n`;
  const child = (patch: string): string => `import { extendTheme } from "@theme-registry/refract";\nimport parent from "./pb.ts";\nexport default extendTheme(parent, ${patch});\n`;
  it("a child's report has no Dropped section (the parent's dark and the rest are not its to list)", () => {
    const dir = project([], { "pb.ts": PB, "c.ts": child('{ colors: { brand: { base: "#e8590c" } } }') });
    const r = run(dir, "c.ts");
    expect(r.status, r.stderr).toBe(0);
    // a child lists no "Dropped" tones: the parent's tokens are not this file's to report
    expect(read(dir, "migrate-report.md")).not.toContain("## Dropped");
  });
  it("merge.hidden-base that keeps what 0.1's merge kept is a done line, not a decision", () => {
    const dir = project([], { "pb.ts": PB, "c.ts": child('{ colors: { brand: { base: "#e8590c" } } }') });
    const r = run(dir, "c.ts");
    const its = itemsOf(r.stdout);
    expect(its.some((i) => i.kind === "done" && i.what.includes("keeps the parent's") && i.what.includes("0.1's merge kept them"))).toBe(true);
    expect(its.some((i) => i.kind === "check" && i.what.includes("hidden-base"))).toBe(false);
  });
  it("a bare string over a token the parent holds more under: 0.1 dropped the rest, and the report says so", () => {
    const dir = project([], { "pb.ts": PB, "c.ts": child('{ colors: { brand: "#e8590c" } }') });
    const r = run(dir, "c.ts");
    const its = itemsOf(r.stdout);
    expect(its).toContainEqual(expect.objectContaining({ kind: "check", path: "colors.brand", what: expect.stringContaining("0.1 replaced the whole token") }));
    expect(its.some((i) => i.kind === "done" && i.what.includes("0.1's merge kept them"))).toBe(false);
  });
});

describe("4. utilities (Q1233)", () => {
  const theme = JSON.parse(readFileSync(join(FIX, "utilities.json"), "utf8")) as Dict;
  const r = migrate(theme);
  const u = (r.raw as Dict)["utilities"] as Dict;

  it("families become include.properties, exclude and states are kept, breakpoints are at, containers stay, a whole family is true", () => {
    expect(u["spacing"]).toEqual({ states: ["hover", "group-hover"], at: true, include: { properties: ["p", "m"] }, exclude: ["sm"] });
    expect(u["colors"]).toEqual({ states: ["hover", "busy", "stateOpen"], env: ["print", "reduced-motion"], containers: true, include: { properties: ["bg", "text"] }, exclude: ["chart"] });
    expect(u["shadows"]).toEqual({ include: { properties: ["shadow"] } });
    expect(u["interaction"]).toBe(true);
    expect(u["filters"]).toEqual({ include: { properties: ["blur"] } });
    expect(Object.keys(u).sort()).toEqual(["colors", "filters", "interaction", "shadows", "spacing"]);
  });

  it("a 0.1 aria or data state reads the alias 220a writes, declared once; peer- and motion-safe are cut and listed", () => {
    const states = (r.raw as Dict)["states"] as Dict;
    expect(Object.keys(states).sort()).toEqual(["busy", "stateOpen"]);
    // each cut state is one dropped item for the theme, with the 0.1 class names per category (222b)
    expect(r.items.filter((i) => i.kind === "dropped" && i.what.includes("peer-focus"))).toHaveLength(1);
    expect(r.items.filter((i) => i.kind === "dropped" && i.what.includes("motion-safe"))).toHaveLength(1);
    expect(r.items.find((i) => i.kind === "dropped" && i.what.includes("peer-focus"))!.entries).toEqual(["spacing: <was>-utilities-peer-focus-<family>-<value>"]);
  });

  it("the class names are one rule with every family's name; no effects class is dropped; stack and the hover/md order are listed once", () => {
    const rule = r.items.find((i) => i.kind === "utility" && i.path === "utilities" && i.what.includes("named another way"))!;
    expect(rule.entries.some((e) => e.startsWith("spacing: ") && e.includes("padding-<token> → p-<token>"))).toBe(true);
    expect(rule.entries).toContain("<was>-utilities-<breakpoint>-<family>-<token> → <prefix>-<breakpoint>:<short>-<token>");
    expect(r.items.filter((i) => i.kind === "dropped" && i.path === "utilities.effects")).toEqual([]);
    expect(r.items.filter((i) => i.kind === "utility" && i.what.startsWith("stack: true"))).toHaveLength(1);
    expect(r.items.filter((i) => i.kind === "utility" && i.what.includes("hover: beats md:"))).toHaveLength(1);
    // the family-level include narrowed text only: 0.2 narrows the whole family, so the superset is written (no token narrowing) and the extra classes are listed (finding 8)
    expect(r.items.some((i) => i.kind === "utility" && i.entries.some((e) => e.includes("text: 0.1 made only ink, muted; 0.2 also makes every other token of the scale")))).toBe(true);
  });

  it("the written theme builds; the build's not-yet warning for a utility prefix is a check line of the report, and the names carry the real prefix", () => {
    const dir = project(["utilities.json"]);
    const out = run(dir, "utilities.json");
    ok(out);
    const its = itemsOf(out.stdout);
    expect(its).toContainEqual(expect.objectContaining({ kind: "check", path: "utilities.spacing", what: expect.stringContaining("mode and group- prefixes on utilities is not supported yet") }));
    const names = its.find((i) => i.kind === "utility" && i.path === "utilities" && i.what.includes("named another way"))!;
    // the rule is told once, with the real prefixes, and each category's names after it
    expect(names.entries.some((e) => e.startsWith("spacing: ") && e.includes("padding-<token> → p-<token>") && e.endsWith("(each as dt-utilities-<name> → acme-<new name>)"))).toBe(true);
    expect(JSON.parse(out.stdout)).toMatchObject({ counts: { error: 0 } });
  });

  it("breakpoints: true names breakpoints, so a theme that wrote none gets 0.1's defaults (221); a child does not write them", () => {
    const withNone = migrate({ colors: { ink: "#111111" }, layout: { spacing: { sm: 8 } }, utilities: { spacing: { breakpoints: true } } });
    expect((withNone.raw as Dict)["breakpoints"]).toEqual({ sm: 576, md: 768, lg: 992, xl: 1280 });
    const child = migrate({ utilities: { spacing: { breakpoints: true } } }, { child: true });
    expect((child.raw as Dict)["breakpoints"]).toBeUndefined();
    expect((child.raw as Dict)["utilities"]["spacing"]).toEqual({ at: true });
  });

  it("a list of families for breakpoints is listed (0.2's at is for the whole family); a family's own states too", () => {
    const x = migrate(JSON.parse(readFileSync(join(FIX, "utilities-states.json"), "utf8")) as unknown);
    expect((x.raw as Dict)["utilities"]["spacing"]).toEqual({ states: ["hover"], at: true });
    expect((x.raw as Dict)["utilities"]["colors"]).toEqual({ states: ["focusVisible"], include: { properties: ["bg", "text", "border"] } });
    expect(x.items.some((i) => i.kind === "utility" && i.entries.some((e) => e.includes("0.1 made no breakpoint classes for it")))).toBe(true);
  });

  it("containers: true is the container classes of the category; the container the theme declares is kept", () => {
    const x = migrate({ containers: { card: { sizes: { sm: 280 } } }, layout: { spacing: { sm: 8 } }, utilities: { spacing: { containers: true } } });
    expect((x.raw as Dict)["utilities"]["spacing"]).toEqual({ containers: true });
    expect((x.raw as Dict)["containers"]).toEqual({ card: { sizes: { sm: 280 } } });
  });

  it("a category 0.1 does not know, or false, writes nothing and says so", () => {
    const x = migrate({ layout: { spacing: { sm: 8 } }, utilities: { spacing: false, widgets: true } });
    expect((x.raw as Dict)["utilities"]).toBeUndefined();
    expect(x.items.find((i) => i.path === "utilities.widgets")?.what).toContain("not one 0.1 builds");
  });
});

describe("5. 218's config rows, re-checked", () => {
  it("reducedMotion: \"scoped\" is globals.reducedMotion: \"scoped\" in the theme; keep is utilities.keep with an item for the names", () => {
    const dir = project([], {
      "theme.config.ts": `import { createCssAdapter } from "@theme-registry/refract-css";\nexport default { raw: { colors: { ink: "#111111" }, layout: { spacing: { sm: 8 } }, utilities: { spacing: { breakpoints: true } } }, targets: [{ adapter: createCssAdapter({ prefix: "acme", reducedMotion: "scoped" }), outDir: "css", keep: ["acme-utilities-padding-sm"] }] };\n`,
    });
    mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
    for (const n of ["refract-css"]) cpSync(join(PKG, "..", n), join(dir, "node_modules", "@theme-registry", n), { recursive: true, dereference: false, verbatimSymlinks: true });
    const r = run(dir, "theme.config.ts");
    expect(r.status, r.stderr + r.stdout).toBe(0);
    const theme = json(dir, "theme.json");
    expect(theme["globals"]).toEqual({ reducedMotion: "scoped" });
    expect(theme["utilities"]["keep"]).toEqual(["p-sm"]);
    expect(theme["utilities"]["spacing"]).toEqual({ at: true });
    expect(itemsOf(r.stdout)).toContainEqual(expect.objectContaining({ kind: "utility", path: "utilities.keep" }));
  });

  it("keep names are rewritten with the breakpoint and the state in front; a name 0.2 has no class for is listed with the reason and not written", () => {
    const dir = project([], {
      "theme.config.ts": `import { createCssAdapter } from "@theme-registry/refract-css";\nexport default { raw: { colors: { ink: "#111111" }, layout: { spacing: { sm: 8 } }, utilities: { spacing: { states: ["hover"], breakpoints: true }, interaction: true } }, targets: [{ adapter: createCssAdapter({ prefix: "acme" }), outDir: "css", keep: ["acme-utilities-md-hover-padding-sm", "acme-utilities-cursor-wait"] }] };\n`,
    });
    mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
    cpSync(join(PKG, "..", "refract-css"), join(dir, "node_modules", "@theme-registry", "refract-css"), { recursive: true, dereference: false, verbatimSymlinks: true });
    const r = run(dir, "theme.config.ts");
    expect(r.status, r.stderr + r.stdout).toBe(0);
    expect(json(dir, "theme.json")["utilities"]["keep"]).toEqual(["md:hover:p-sm"]);
    expect(itemsOf(r.stdout)).toContainEqual(expect.objectContaining({ kind: "dropped", path: "utilities.keep", entries: [expect.stringContaining("acme-utilities-cursor-wait")] }));
    expect(itemsOf(r.stdout)).toContainEqual(expect.objectContaining({ kind: "utility", path: "utilities.keep", what: expect.stringContaining("1 distinct name written") }));
  });

  it("a config that imports shortNames from the naming entry loads", () => {
    const dir = project([], {
      "theme.config.ts": `import { createCssAdapter } from "@theme-registry/refract-css";\nimport { shortNames } from "@theme-registry/refract/naming";\nexport default { raw: { colors: { ink: "#111111" } }, targets: [{ adapter: createCssAdapter({ prefix: "acme", naming: shortNames() }), outDir: "css" }] };\n`,
    });
    mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
    cpSync(join(PKG, "..", "refract-css"), join(dir, "node_modules", "@theme-registry", "refract-css"), { recursive: true, dereference: false, verbatimSymlinks: true });
    const r = run(dir, "theme.config.ts");
    expect(r.status, r.stderr + r.stdout).toBe(0);
  });
});
