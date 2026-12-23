// Step 222a (round 4, review findings M5, B1 to B4): a child theme migrated is the theme 0.1's `extendTheme` made. The 0.1 side is what 0.1 printed for each case (`fixtures/0.1/children-0.1.json`, made by
// `golden/generate-children.cjs` from the 0.1 library with its real `extendTheme`, `createTheme` and CSS adapter: this test never reads that library); the 0.2 side is the 0.1 parent and child migrated by the CLI
// (the parent in memory, the way a user runs it) and built by core. For each probe (a part, its axes, a state) the declarations are compared, and so are the tokens and whether the container changed. A build error
// fails the test, the run exits 0, and the only differences allowed are the ones a case lists.
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { resolve } from "@theme-registry/refract/query";
import { migrate } from "../src/index.ts";

type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const HERE = `${__dirname}/`;
const PKG = join(HERE, "..");
const FIX = join(HERE, "fixtures/0.1");
const spec = JSON.parse(readFileSync(join(FIX, "children-cases.json"), "utf8")) as { parent: Dict; axes: Dict; probes: { id: string; part: string; axes: Dict; st: string | null }[]; tokens: [string, string][]; cases: { name: string; expr?: string; chain?: { mid: string; leaf: string } }[] };
const golden = JSON.parse(readFileSync(join(FIX, "children-0.1.json"), "utf8")) as Record<string, { probes: Record<string, Dict | null>; tokens: Record<string, string | null>; container: string[] }>;
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

const kebab = (p: string): string => p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const show = (v: Dict | string): string => (typeof v === "string" ? v : v["kind"] === "length" ? `${v["value"]}${v["unit"]}` : String(v["value"]));
/** The declarations 0.1 gave a variant of a part and its markers: a value only the parent's variant gives, to see it gone when the variant is removed. */
const MARK: Record<string, [string, string]> = { "button|sm": ["padding", "4px"], "button|lg": ["padding", "12px"], "button|block": ["width", "100%"], "icon|lg": ["width", "24px"] };
const sideOf = (m: [string, string]): string => (m[0] === "padding" ? `${m[0]}-top` : m[0]);

/** 0.1 prints `padding: 8px`; 0.2 resolves the four sides: a one-value shorthand is spelled out. */
const longhands = (d: Dict): Dict =>
  Object.fromEntries(Object.entries(d).flatMap(([k, v]) => (k === "padding" || k === "margin") && !String(v).includes(" ") ? ["top", "right", "bottom", "left"].map((s) => [`${k}-${s}`, v]) : [[k, v]]));
const base01 = `export default ${JSON.stringify(spec.parent)};\n`;
function setup(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "refract-migrate-equiv-"));
  made.push(dir);
  for (const [n, t] of Object.entries(files)) writeFileSync(join(dir, n), t);
  writeFileSync(join(dir, "axes.json"), JSON.stringify(spec.axes));
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "acme-web", type: "module" }));
  mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
  cpSync(join(PKG, "node_modules", "@theme-registry", "refract"), join(dir, "node_modules", "@theme-registry", "refract"), { recursive: true, dereference: false, verbatimSymlinks: true });
  return dir;
}
const cli = (dir: string, ...args: string[]) => spawnSync(process.execPath, [join(PKG, "dist/bin.js"), "migrate", "--json", "--axes", "axes.json", "--force", ...args], { cwd: dir, encoding: "utf8" });
const jsonOf = (dir: string, f: string): Dict => JSON.parse(readFileSync(join(dir, f), "utf8")) as Dict;

/** Builds a theme over its parents (`load` answers each `extends` by the stem of its file name); a build error fails the test. */
async function built(theme: Dict, parents: Record<string, Dict>) {
  const b = await build(theme as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [], file: "/x/theme.json", load: async (t: { path?: string }) => ({ theme: parents[(t.path ?? "").replace(/^.*\//, "").replace(/\..*$/, "")], format: "json" }) } as never);
  expect(b.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return b;
}
type Built = Awaited<ReturnType<typeof built>>;
const effective = (b: Built, part: string, axes: Dict, st: string | null): Dict | null => {
  let rs;
  try {
    rs = (resolve(b.model as never, part, { axes, ...(st !== null && { states: [st] }) } as never) as { property: string; value: Dict; inherited?: true }[]).filter((r) => r.inherited !== true);
  } catch {
    return null;
  }
  return Object.fromEntries(rs.map((r) => [kebab(r.property), show(r.value["value"] !== undefined ? (r.value as Dict) : (r.value as Dict))]));
};
const tokenOf = (b: Built, path: string): string | null => {
  const t = (b.model as unknown as { tokens: { path: string; computed?: Dict }[] }).tokens.find((x) => x.path === path);
  return t?.computed === undefined ? null : show(t.computed);
};
const containerOf = (b: Built): string => JSON.stringify(JSON.parse(b.files["manifest.json"] as string).structures?.layout?.container ?? null);

// what differs, case by case: probe ids where 0.2 is not 0.1, with why (none today)
const DIFFERS: Record<string, string[]> = {};

describe("a migrated child and its migrated parent are the theme 0.1's extendTheme made", () => {
  const parent02 = migrate(spec.parent, { axes: spec.axes as never }).raw as Dict;
  for (const c of spec.cases) {
    it(c.name, async () => {
      let dir: string;
      let theme: Dict;
      const parents: Record<string, Dict> = { base: parent02 };
      if (c.chain !== undefined) {
        dir = setup({ "base.ts": base01, "mid.ts": `import { extendTheme } from "@theme-registry/refract";\nimport base from "./base.ts";\nexport default extendTheme(base, ${c.chain.mid});\n`, "leaf.ts": `import { extendTheme } from "@theme-registry/refract";\nimport mid from "./mid.ts";\nexport default extendTheme(mid, ${c.chain.leaf});\n` });
        const m = cli(dir, "--out", "mid.json", "mid.ts");
        expect(m.status, m.stderr + m.stdout).toBe(0);
        parents["mid"] = jsonOf(dir, "mid.json");
        const l = cli(dir, "--out", "leaf.json", "leaf.ts");
        expect(l.status, l.stderr + l.stdout).toBe(0);
        theme = jsonOf(dir, "leaf.json");
        expect(theme["extends"]).toBe("./mid.ts");
      } else {
        dir = setup({ "base.ts": base01, "child.ts": `import { extendTheme } from "@theme-registry/refract";\nimport parent from "./base.ts";\nexport default ${c.expr};\n` });
        const r = cli(dir, "--out", "child.json", "child.ts");
        expect(r.status, r.stderr + r.stdout).toBe(0);
        theme = jsonOf(dir, "child.json");
        expect(theme["extends"]).toBe("./base.ts");
      }
      const b = await built(theme, parents);
      const alone = await built({ format: 2, extends: "./base.ts" }, parents);
      const g = golden[c.name]!;
      const diffs: string[] = [];
      for (const p of spec.probes) {
        const want = g.probes[p.id] ?? null;
        const got = effective(b, p.part, p.axes, p.st);
        const stem = p.id.split("|").slice(0, 2).join("|");
        if (want === null) {
          // 0.1 prints no class: the value or part was removed, and 0.2 must not give the element what only that gave
          const marker = MARK[stem];
          if (marker !== undefined && got !== null && got[sideOf(marker)] === marker[1]) diffs.push(p.id);
          if (p.id.startsWith("card") && got !== null && Object.keys(got).length > 0) diffs.push(p.id);
          continue;
        }
        if (JSON.stringify(Object.entries(got ?? {}).sort()) !== JSON.stringify(Object.entries(longhands(want)).sort())) diffs.push(`${p.id}: 0.1 ${JSON.stringify(want)} / 0.2 ${JSON.stringify(got)}`);
      }
      for (const [path, v] of Object.entries(g.tokens)) {
        if (path.startsWith("layout.container")) continue;
        const got = tokenOf(b, path);
        if (v !== null && got !== null && got !== v && !(v === "0px" && got === "0")) diffs.push(`token ${path}: 0.1 ${v} / 0.2 ${got}`);
        if (v === null && got !== null) diffs.push(`token ${path}: 0.1 none / 0.2 ${got}`);
      }
      // the container changed in 0.1 exactly when it changed in 0.2
      const changed01 = JSON.stringify(g.container) !== JSON.stringify(golden["<parent>"]!.container);
      const changed02 = containerOf(b) !== containerOf(alone);
      if (changed01 !== changed02) diffs.push(`container: changed in 0.1 ${changed01}, in 0.2 ${changed02}`);
      expect(diffs.map((d) => d.split(":")[0]!), diffs.join("\n")).toEqual(DIFFERS[c.name] ?? []);
    });
  }
});
