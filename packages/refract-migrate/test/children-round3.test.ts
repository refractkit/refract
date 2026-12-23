// Step 222a, round 3 (review "Round 2", findings 1 to 6, 9 to 13): a child's axes come from its parent and each value holds its own content (Q1274), a removal is `null` and core drops what read it (Q1272), 0.1's
// replacement semantics are written as nulls or listed, nulls at every level have a 0.2 path or an item, and the parent can be named in every way.
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { migrate } from "../src/index.ts";
import type { ReportItem } from "../src/index.ts";
import { renderReport } from "../src/report.ts";

const HERE = `${__dirname}/`;
const PKG = join(HERE, "..");
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function project(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "refract-migrate-round3-"));
  made.push(dir);
  for (const [n, t] of Object.entries(files)) {
    mkdirSync(join(dir, n, ".."), { recursive: true });
    writeFileSync(join(dir, n), t);
  }
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "acme-web", type: "module" }));
  mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
  cpSync(join(PKG, "node_modules", "@theme-registry", "refract"), join(dir, "node_modules", "@theme-registry", "refract"), { recursive: true, dereference: false, verbatimSymlinks: true });
  return dir;
}
const run = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [join(PKG, "dist/bin.js"), "migrate", "--json", ...args], { cwd, encoding: "utf8" });
const read = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
const json = (dir: string, f: string): Dict => JSON.parse(read(dir, f)) as Dict;
const itemsOf = (stdout: string): ReportItem[] => (JSON.parse(stdout) as { result: { items: ReportItem[] } }).result.items;
const ok = (r: { status: number | null; stderr: string; stdout: string }, code = 0): void => expect(r.status, r.stderr + r.stdout).toBe(code);
const CHILD = (expr: string): string => `import { extendTheme } from "@theme-registry/refract";\nimport parent from "./parent.ts";\nexport default ${expr};\n`;
const built = async (theme: unknown, file: string, parent: unknown) => build(theme as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [], file, load: async () => ({ theme: parent, format: "json" }) } as never);
const errorsOf = (b: Awaited<ReturnType<typeof built>>): string[] => b.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`);
const conditions = (b: Awaited<ReturnType<typeof built>>): string => JSON.stringify((b.model as unknown as { rules: { condition: unknown }[] }).rules.map((r) => r.condition));

/** A parent written the way components/05 writes one: two axes, each value holds its content, the on/off axis its own, and a rule that reads two values. */
const PARENT05 = {
  format: 2,
  components: {
    button: {
      css: { display: "inline-flex" },
      axes: { size: { $default: "md", md: {}, sm: { css: { paddingTop: "4px" } }, lg: { css: { paddingTop: "12px" } } }, block: { true: { css: { cursor: "pointer" } } } },
      when: [{ if: { axis: { size: "sm", block: true } }, css: { fontSize: "12px" } }],
    },
  },
};
const p05 = (): string => `export default ${JSON.stringify(PARENT05)};\n`;

describe("1. a removal is null; core drops what read it, and the report says so in one line (Q1272, findings 3 and 5)", () => {
  it("size.sm and the on/off axis block are null, with no remove entry; the built manifest drops size=sm, block and the rule that read both", async () => {
    const dir = project({ "parent.ts": p05(), "child.ts": CHILD(`extendTheme(parent, { components: { recipes: { button: { root: { variants: { sm: null, block: null } } } } } })`) });
    const r = run(dir, "child.ts");
    ok(r);
    const theme = json(dir, "theme.json");
    expect(theme["components"]["button"]).toEqual({ axes: { size: { sm: null }, block: null } });
    expect(JSON.stringify(theme)).not.toContain("remove");
    expect(errorsOf(await built(theme, join(dir, "theme.json"), PARENT05))).toEqual([]);
    const before = conditions(await built({ format: 2, extends: "p" }, join(dir, "x.json"), PARENT05));
    const after = conditions(await built(theme, join(dir, "theme.json"), PARENT05));
    expect(before).toContain('"size":"sm"');
    expect(before).toContain('"block":"true"');
    expect(after).not.toContain('"size":"sm"');
    expect(after).not.toContain('"block"');
    expect(after).toContain('"size":"lg"');
    // one line each, in the report: the value goes with its content and with every rule that read it; and core's note of the dropped rule
    const done = itemsOf(r.stdout).filter((i) => i.kind === "done" && /is null: the parent's content of/.test(i.what));
    expect(done.map((i) => i.path).sort()).toEqual(["components.button.axes.block", "components.button.axes.size"]);
    expect(itemsOf(r.stdout).filter((i) => i.kind === "done" && /drops the \d+ entr/.test(i.what))).toHaveLength(1);
  });
});

describe("2. a variant's content is inside its value, merged into the parent's value (Q1274, finding 4)", () => {
  it("migrate's own output: an axis on two parts is a carrier list and each value's content is under parts, a two-axis rule stays a when entry (236a: the carrier list)", () => {
    const r = migrate(
      { components: { recipes: { card: { root: { css: { color: "red" }, variants: { sm: { css: { gap: "1px" }, states: [{ state: "hover", css: { gap: "2px" } }] }, lg: { css: { gap: "3px" } }, flat: { css: { margin: "0" } } } }, title: { css: { fontSize: "1px" }, variants: { sm: { css: { fontSize: "2px" } } } } } } } },
      { axes: { card: { root: "root", axes: { size: ["root.sm", "root.lg", "title.sm"], flat: ["root.flat"] }, defaults: { size: "md" }, parts: { title: "title" } } as never } },
    );
    const card = (r.raw as Dict)["components"]["card"];
    expect(card["axes"]["size"]["$part"]).toEqual(["root", "title"]);
    expect(card["axes"]["size"]["sm"]).toEqual({ parts: { root: { css: { gap: "1px" }, states: { hover: { css: { gap: "2px" } } } }, title: { css: { fontSize: "2px" } } } });
    expect(card["axes"]["size"]["lg"]).toEqual({ parts: { root: { css: { gap: "3px" } } } });
    expect(card["axes"]["size"]["md"]).toEqual({});
    expect(JSON.stringify(card["when"] ?? [])).not.toContain('"size"');
  });

  it("a child's changed value merges into the parent's value written the components/05 way, and builds with 0 errors; the rule on two values stays", async () => {
    const dir = project({ "parent.ts": p05(), "child.ts": CHILD(`extendTheme(parent, { components: { recipes: { button: { root: { variants: { lg: { css: { paddingTop: "20px", marginTop: "2px" } } } } } } } })`) });
    ok(run(dir, "child.ts"));
    const theme = json(dir, "theme.json");
    expect(theme["components"]["button"]).toEqual({ axes: { size: { lg: { css: { paddingTop: "20px", marginTop: "2px" } } } } });
    const b = await built(theme, join(dir, "theme.json"), PARENT05);
    expect(errorsOf(b)).toEqual([]);
    expect(conditions(b)).toContain('"block":"true"');
    expect(conditions(b)).toContain('"size":"sm"');
  });
});

describe("3. the parent's axes first: a new value goes on the axis it belongs to, listed once (Q1275, finding 6)", () => {
  const two = { format: 2, components: { button: { axes: { size: { $default: "md", md: {}, sm: { css: { gap: "1px" } } }, tone: { $default: "plain", plain: {}, danger: { css: { color: "red" } } } } } } };
  it("a value beside a sibling of its recipe goes on the sibling's axis; a lone new value goes on the one axis with several values; no axis is guessed", () => {
    const sib = migrate({ components: { recipes: { button: { root: { variants: { danger: { css: { color: "darkred" } }, xl: { css: { gap: "9px" } } } } } } } }, { child: true, parent: two });
    const axes = (sib.raw as Dict)["components"]["button"]["axes"];
    expect(axes).toEqual({ tone: { danger: { css: { color: "darkred" } }, xl: { css: { gap: "9px" } } } });
    const other = migrate({ components: { recipes: { button: { root: { variants: { sm: { css: { gap: "2px" } }, xl: { css: { gap: "9px" } } } } } } } }, { child: true, parent: two });
    expect((other.raw as Dict)["components"]["button"]["axes"]).toEqual({ size: { sm: { css: { gap: "2px" } }, xl: { css: { gap: "9px" } } } });
    expect(sib.items.filter((i) => i.kind === "axis-guess")).toEqual([]);
    const placed = sib.items.filter((i) => i.kind === "check" && /new value of the parent's axis/.test(i.what));
    expect(placed).toHaveLength(1);
    expect(placed[0]!.what).toContain("xl");
    // one axis with several values in the parent: the new value is on it
    const one = { format: 2, components: { button: { axes: { size: { $default: "md", md: {}, sm: { css: { gap: "1px" } } }, ghost: [true] } } } };
    const lone = migrate({ components: { recipes: { button: { root: { variants: { xl: { css: { gap: "9px" } } } } } } } }, { child: true, parent: one });
    expect((lone.raw as Dict)["components"]["button"]["axes"]).toEqual({ size: { xl: { css: { gap: "9px" } } } });
    expect(lone.items.filter((i) => i.kind === "axis-guess")).toEqual([]);
  });
});

describe("4. 0.1's semantics are kept, or listed (findings 1, 2, 9)", () => {
  const P = { format: 2, components: { button: { css: { display: "flex", cursor: "pointer" }, states: { hover: { css: { opacity: "0.8", color: "red" } }, disabled: { css: { opacity: "0.5" } } }, axes: { size: { $default: "md", md: {}, lg: { css: { paddingTop: "12px", marginTop: "1px" } } } } } } };
  it("a value written again after a null replaces the parent's whole: it is written with $replace: true (Q1276)", () => {
    const r = migrate({ components: { recipes: { button: { root: { variants: { lg: { css: { gap: "9px" } } } } } } } }, { child: true, parent: P, readded: [["components", "recipes", "button", "root", "variants", "lg"]] });
    expect((r.raw as Dict)["components"]["button"]["axes"]["size"]["lg"]).toEqual({ $replace: true, css: { gap: "9px" } });
  });

  it("a child's states list replaces the parent's: a state the list omits has each declaration null, and a state it names keeps only what it names", () => {
    const r = migrate({ components: { recipes: { button: { root: { states: [{ state: "hover", css: { opacity: "0.6" } }] } } } } }, { child: true, parent: P, axes: { button: { root: "root" } } });
    expect((r.raw as Dict)["components"]["button"]["states"]).toEqual({ hover: { css: { color: null, opacity: "0.6" } }, disabled: { css: { opacity: null } } });
  });

  it("null on a pseudo block, on a variant's css, and on a variant's states are mapped per declaration, the parent's own", () => {
    const withPseudo = { format: 2, components: { button: { pseudo: { before: { css: { content: '""', color: "red" } } }, axes: { size: { $default: "md", md: {}, lg: { css: { gap: "1px" }, states: { hover: { css: { gap: "2px" } } } } } } } } };
    const r = migrate({ components: { recipes: { button: { root: { pseudo: { before: null }, variants: { lg: { css: null, states: null } } } } } } }, { child: true, parent: withPseudo });
    const b = (r.raw as Dict)["components"]["button"];
    expect(b["pseudo"]).toEqual({ before: { css: { content: null, color: null } } });
    expect(b["axes"]["size"]["lg"]).toEqual({ css: { gap: null }, states: { hover: { css: { gap: null } } } });
    expect(r.items.filter((i) => i.kind === "unmigrated")).toEqual([]);
  });

  it("the same nulls with no parent to read are listed, not dropped", () => {
    const r = migrate({ components: { recipes: { button: { root: { pseudo: { before: null }, variants: { lg: { css: null, states: null } } } } } } }, { child: true, axes: { button: { root: "root", axes: { size: ["lg"] }, defaults: { size: "md" } } } });
    expect(r.items.filter((i) => i.kind === "unmigrated").map((i) => i.what)).toEqual(expect.arrayContaining([expect.stringContaining("null removes the before block"), expect.stringContaining("null removes the css of lg"), expect.stringContaining("null removes the states of lg")]));
  });

  it("a spread followed by a top-level key replaces the parent's whole key: each parent entry the child lacks is null, and a rule it cannot null is listed", async () => {
    const dir = project({ "parent.ts": `export default ${JSON.stringify({ ...P, colors: { ink: "#111111", promo: "#f59e0b" } })};\n`, "child.ts": CHILD(`{ ...extendTheme(parent, { colors: { ink: "#222222" } }), colors: { ink: "#333333" } }`) });
    ok(run(dir, "child.ts"));
    expect(json(dir, "theme.json")["colors"]).toEqual({ ink: "#333333", promo: null });
    expect(itemsOf(run(dir, "child.ts", "--force").stdout).some((i) => /beside a spread of the result/.test(i.what) && i.kind === "done")).toBe(true);
  });

  it("the README says what holds (patches replace by 0.1's rules, a null that a later patch writes over is kept, and what 0.2 cannot null is listed)", () => {
    const text = readFileSync(join(PKG, "README.md"), "utf8");
    expect(text).not.toMatch(/never dropped/);
    expect(text).not.toMatch(/merge[sd]? among themselves/);
    expect(text).toMatch(/writes the key again/);
  });
});

describe("5. null at every level has its 0.2 path or an item (finding 10)", () => {
  const out = (t: Dict) => migrate(t, { child: true });
  it("a token's variant null is the token's child null; components, layout and components.recipes null are listed, and none gives a shape error", async () => {
    expect((out({ layout: { spacing: { variants: { lg: null } } } }).raw as Dict)["layout"]["spacing"]).toEqual({ lg: null });
    expect((out({ typography: { fontSize: { variants: { sm: null } } } }).raw as Dict)["typography"]["fontSize"]).toEqual({ sm: null });
    for (const t of [{ components: null }, { layout: null }, { components: { recipes: null } }]) {
      const r = out(t as Dict);
      expect(r.items.filter((i) => i.kind === "unmigrated" && /null removes something here in 0\.1/.test(i.what)), JSON.stringify(t)).toHaveLength(1);
      expect(JSON.stringify(r.raw)).not.toContain("null");
      const b = await built(r.raw, "/x/theme.json", { format: 2 });
      expect(errorsOf(b), JSON.stringify(t)).toEqual([]);
    }
  });
});

describe("6. the parent in every form (finding 11)", () => {
  it("--parent with an expression parent is used and said so: the parent is read from the flag", () => {
    const dir = project({ "parent.json": JSON.stringify(PARENT05), "child.ts": `import { extendTheme } from "@theme-registry/refract";\nexport default extendTheme({ colors: { ink: "#111111" } }, { colors: { ink: "#222222" } });\n` });
    const r = run(dir, "child.ts", "--parent", "./parent.json");
    expect(itemsOf(r.stdout).some((i) => i.path === "extends" && /--parent .*parent\.json/.test(i.what))).toBe(true);
  });

  it("a 0.2 JSON parent from a package is a valid parent (no format-key exit 2), and a 0.1 package parent's fix says to upgrade it", () => {
    const dir = project({
      "child.ts": `import { extendTheme } from "@theme-registry/refract";\nimport parent from "acme-theme/theme.json" with { type: "json" };\nexport default extendTheme(parent, { colors: { ink: "#222222" } });\n`,
      "node_modules/acme-theme/package.json": JSON.stringify({ name: "acme-theme", version: "2.0.0", exports: { "./theme.json": "./theme.json" } }),
      "node_modules/acme-theme/theme.json": JSON.stringify({ format: 2, colors: { ink: "#111111" } }),
    });
    const r = run(dir, "child.ts");
    expect(r.status, r.stderr + r.stdout).not.toBe(2);
    expect(json(dir, "theme.json")["extends"]).toBe("acme-theme/theme.json");
  });
});

describe("7. wording (finding 12, child side)", () => {
  it("the re-seed check names the parent's 0.2 keys (soft: null)", () => {
    const dir = project({
      "parent.ts": `export default ${JSON.stringify({ format: 2, colors: { brand: { ladder: "#6d28d9", soft: "#eeeeff" }, ink: "#111111" } })};\n`,
      "child.ts": CHILD(`extendTheme(parent, { colors: { brand: "#e8590c" } })`),
    });
    const r = run(dir, "child.ts");
    ok(r);
    const reseed = itemsOf(r.stdout).filter((i) => i.path === "colors.brand" && i.what.startsWith("0.1 replaced the whole token"));
    expect(reseed).toHaveLength(1);
    expect(reseed[0]!.fix).toContain("soft: null");
    expect(reseed[0]!.fix).not.toContain("text: null");
  });

  it("an item whose fix is none asks nothing: it is listed as done, not counted as a decision", () => {
    const text = renderReport({ file: "t.ts", items: [{ kind: "utility", path: "utilities.x", source: {}, what: "states are written as 0.2 names them", fix: "none: the classes carry these prefixes", entries: [] }, { kind: "check", path: "a", source: {}, what: "w", fix: "do it", entries: [] }], deltaE: 2 });
    expect(text).toContain("1 decisions to make");
    expect(text).toContain("1 done");
  });
});

describe("8. round 4: parents without a default, reads of a removed value, and the parent's own axis map (B2 to B4, M6)", () => {
  const NODEF = { format: 2, components: { alert: { css: { display: "flex" }, axes: { kind: { info: { css: { color: "blue" } }, warn: { css: { color: "orange" } }, danger: { css: { color: "red" } } } } } } };
  const patch = (variants: Dict) => ({ components: { recipes: { alert: { root: { variants } } } } });
  it("a components/05 parent with no $default: the first key is the default, a single patched value is not an on/off axis, and no value is invented", async () => {
    for (const variants of [{ warn: { css: { color: "gold" } } }, { warn: { css: { color: "gold" } }, danger: { css: { color: "crimson" } } }]) {
      const r = migrate(patch(variants), { child: true, parent: NODEF });
      const kind = (r.raw as Dict)["components"]["alert"]["axes"]["kind"];
      expect(kind, JSON.stringify(variants)).toEqual(Object.fromEntries(Object.entries(variants)));
      expect(r.items.filter((i) => i.kind === "axis-guess")).toEqual([]);
      const b = await built({ ...(r.raw as Dict), extends: "./p.json" }, "/x/theme.json", NODEF);
      expect(errorsOf(b)).toEqual([]);
    }
  });

  it("a same-component within read of a value the child removes is dropped with it: the build has 0 errors and no rule reads size=sm (Q1277)", async () => {
    const old = { components: { recipes: { box: { root: { css: { display: "flex" }, variants: { sm: { css: { gap: "1px" } } } }, tick: { css: { opacity: "0" }, states: [{ within: "root.sm", css: { opacity: "1" } }] } } } } };
    const axes = { box: { root: "root", axes: { size: ["root.sm"] }, defaults: { size: "md" } } };
    const parent = migrate(old, { axes: axes as never }).raw as Dict;
    const child = migrate({ components: { recipes: { box: { root: { variants: { sm: null } } } } } }, { child: true, parent, parentAxes: axes as never, parentOld: old });
    expect((child.raw as Dict)["components"]["box"]["axes"]).toEqual({ size: { sm: null } });
    const b = await built({ ...(child.raw as Dict), extends: "./p.json" }, "/x/theme.json", parent);
    expect(errorsOf(b)).toEqual([]);
    expect(conditions(b)).not.toContain('"size":"sm"');
  });

  it("the parent's axis map is the child's: a part's variant lands on the part's axis, not the root's (B2), and --axes is the parent's map", async () => {
    const old = { components: { recipes: { button: { root: { css: { display: "flex" }, variants: { lg: { css: { gap: "3px" } } } }, icon: { css: { width: "16px" }, variants: { lg: { css: { width: "24px" } } } } } } } };
    const axes = { button: { root: "root", axes: { size: ["root.lg"], bigIcon: ["icon.lg"] }, defaults: { size: "md" } } };
    const parent = migrate(old, { axes: axes as never });
    const r = migrate({ components: { recipes: { button: { icon: { variants: { lg: { css: { width: "30px" } } } } } } } }, { child: true, parent: parent.raw, parentAxes: parent.axes, parentOld: old });
    expect(JSON.stringify((r.raw as Dict)["components"]["button"])).toContain('"bigIcon"');
    expect(JSON.stringify((r.raw as Dict)["components"]["button"])).not.toContain('"size"');
    expect(r.items.filter((i) => i.kind === "axis-guess")).toEqual([]);
  });
});
