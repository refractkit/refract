// M1.T6.S6 (step 166): `files: "components"` (ADR 0007 decision 1, ADR 0010 decision 1): `components/<name>.css` per component, each file opening with the layer statement; `theme.css` keeps tokens, reset, globals.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { defineAdapter } from "@theme-registry/refract/adapter";
import { canonCss, golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;
const run = async (theme: R, adapter: R, prefix = "df") => build(theme as never, { prefix, adapters: [{ use: "css", ...adapter }] } as never, { adapters: { css } } as never);
const read = (...p: string[]) => readFileSync(golden("expected", ...p), "utf8");
const statement = (c: string): string => c.slice(0, c.indexOf(";") + 1);
const files = (r: Awaited<ReturnType<typeof run>>): Record<string, string> => (r.outputs["css"] ?? {}) as Record<string, string>;
const errors = (r: Awaited<ReturnType<typeof run>>): string[] => r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`);
const EXTRAS = { skip: ["keyframes", "animation", "transition"] };

describe("the css-components golden", () => {
  it("the build prints theme.css and components/button.css equal per canonical rule, statement included", async () => {
    const r = await run(await load("theme", "theme.ts"), { forcedColors: true, files: "components" });
    expect(errors(r)).toEqual([]);
    const f = files(r);
    expect(Object.keys(f).filter((k) => k.endsWith(".css")).sort()).toEqual(["components/button.css", "theme.css"]);
    expect(canonCss(f["theme.css"]!)).toEqual(canonCss(read("css-components", "theme.css")));
    expect(canonCss(f["components/button.css"]!)).toEqual(canonCss(read("css-components", "components", "button.css")));
    expect(statement(f["components/button.css"]!).replace(/\s+/g, " ")).toBe(statement(read("css-components", "components", "button.css")).replace(/\s+/g, " "));
  });
  it("files unset keeps one theme.css equal to the css-only golden", async () => {
    const r = await run(await load("theme", "theme.ts"), { forcedColors: true });
    expect(Object.keys(files(r)).filter((k) => k.endsWith(".css"))).toEqual(["theme.css"]);
    expect(canonCss(files(r)["theme.css"]!)).toEqual(canonCss(read("css-only", "theme.css")));
  });
});

describe("several components, instance parts, forced colors", () => {
  it("each component gets a file with the statement; the files together hold the single file's rules, per layer in order", async () => {
    const theme = await load("extras", "theme", "extras.ts");
    const one = await run(theme, { ...EXTRAS, forcedColors: true }, "ex");
    const split = await run(theme, { ...EXTRAS, forcedColors: true, files: "components" }, "ex");
    expect(errors(split)).toEqual([]);
    const f = files(split);
    const comps = Object.keys(f).filter((k) => k.startsWith("components/") && k.endsWith(".css"));
    expect(comps.length).toBeGreaterThan(1);
    const all = canonCss(files(one)["theme.css"]!);
    const stmt = statement(files(one)["theme.css"]!);
    for (const k of ["theme.css", ...comps]) expect(statement(f[k]!)).toBe(stmt);
    const joined = ["theme.css", ...comps].flatMap((k) => canonCss(f[k]!).slice(1));
    // a forced-colors fix with one body is one list in the single file and one rule per component in the split files (E12: grouped within a component only): compared by selector
    const fix = (l: string): boolean => l.includes("(forced-colors: active)") && /\| outline(-offset)?: /.test(l);
    expect([...joined.filter((l) => !fix(l))].sort()).toEqual([...all.slice(1).filter((l) => !fix(l))].sort());
    const flat = (ls: string[]): string[] => ls.filter(fix).flatMap((l) => { const [at, sel, decl] = l.split(" | "); return (sel!.match(/\.ex-[\w-]+(?:[^,]*)/g) ?? []).map((x) => `${at} | ${x.trim()} | ${decl}`); }).sort();
    expect(flat(joined)).toEqual(flat(all.slice(1)));
    expect(joined.filter(fix).every((l) => !l.split(" | ")[1]!.includes(","))).toBe(true);
    // an instance part's rules sit in its component's file, in an instances layer
    const rail = f["components/rail.css"];
    expect(rail).toBeDefined();
    expect(rail).toMatch(/@layer refract\.base\.instances \{/);
    // a file holds the rules of its own component alone
    for (const k of comps) {
      const name = k.slice("components/".length, -".css".length);
      for (const l of canonCss(f[k]!).slice(1)) expect(l, `${k}: ${l}`).toMatch(new RegExp(`\\.ex-${name}(?![\\w])`));
    }
    expect(canonCss(f["theme.css"]!).slice(1).every((l) => !/\.ex-rail(?![\w])/.test(l))).toBe(true);
  });
  it("minify and banner apply to every file", async () => {
    const theme = await load("extras", "theme", "extras.ts");
    const r = await run(theme, { ...EXTRAS, files: "components", minify: true, banner: "built by refract" }, "ex");
    expect(errors(r)).toEqual([]);
    const f = files(r);
    const names = Object.keys(f).filter((k) => k.endsWith(".css"));
    expect(names.length).toBeGreaterThan(2);
    for (const k of names) {
      expect(f[k]!.startsWith("/*")).toBe(true);
      expect(f[k]!).toContain("built by refract");
      if (k !== "fonts.css") expect(f[k]!).toContain("@layer refract.tokens,"); // fonts.css holds no layered rule, so no statement (Q1138)
      expect(f[k]!).not.toMatch(/\n\s/);
    }
  });
  it("an unknown files value is a config error", async () => {
    const r = await run(await load("theme", "theme.ts"), { files: "all" });
    expect(errors(r).join("\n")).toContain("files takes");
  });
});

describe("files that meet", () => {
  it("two files that differ only by case fail the instance (adapter.failed, core's own check), naming both", async () => {
    const two = defineAdapter({ name: "x", capabilities: { kinds: [], cascade: "layers" }, print: () => [{ path: "components/Button.css", contents: "a" }, { path: "components/button.css", contents: "b" }] });
    const r = await build({ format: 2 } as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css: two } } as never);
    const m = r.messages.find((x) => x.code === "adapter.failed");
    expect(m?.problem).toContain("Button.css");
    expect(m?.problem).toContain("button.css");
    expect(r.outputs["css"]).toBeUndefined();
  });
});

describe("names, empty components, anchors", () => {
  const comp = (extra: R = {}): R => ({ format: 2, components: { iconButton: { parts: { root: { element: "button", css: { display: "flex" } } } }, ...extra } });
  it("a component file uses the printed kebab name", async () => {
    const r = await run(comp(), { files: "components" });
    expect(errors(r)).toEqual([]);
    expect(Object.keys(files(r)).filter((k) => k.startsWith("components/") && k.endsWith(".css"))).toEqual(["components/icon-button.css"]);
  });
  it("two components whose printed names meet (iconButton, IconButton) are core's name.clash, so no two files meet", async () => {
    const r = await run(comp({ IconButton: { parts: { root: { element: "button", css: { display: "block" } } } } }), { files: "components" });
    expect(r.messages.filter((m) => m.code === "name.clash").map((m) => m.path)).toEqual(["components.IconButton"]);
  });
  it("iconButton and iconbutton print different names, so two files", async () => {
    const r = await run(comp({ iconbutton: { parts: { root: { element: "button", css: { display: "block" } } } } }), { files: "components" });
    expect(errors(r)).toEqual([]);
    expect(Object.keys(files(r)).filter((k) => k.startsWith("components/") && k.endsWith(".css")).sort()).toEqual(["components/icon-button.css", "components/iconbutton.css"]);
  });
  it("a component with no printable rule still gets a file (one that only establishes a container)", async () => {
    const r = await run({ format: 2, containers: { card: {} }, components: { quiet: { parts: { root: { element: "div", container: "card" } } }, loud: { parts: { root: { element: "div", css: { display: "flex" } } } } } }, { files: "components" });
    expect(errors(r)).toEqual([]);
    const f = files(r);
    expect(Object.keys(f).filter((k) => k.startsWith("components/") && k.endsWith(".css")).sort()).toEqual(["components/loud.css", "components/quiet.css"]);
    // it only establishes a container: the declaration is a rule of its own part, so the file is not empty; a component with nothing at all is not in the model
    expect(f["components/quiet.css"]!).toMatch(/container/);
  });
  it("a free container anchor stays in theme.css; the part's own container declaration travels with the part", async () => {
    const r = await run({ format: 2, containers: { $sizes: { sm: 320 }, card: {} }, components: { panel: { parts: { root: { element: "div", container: "card", css: { display: "block" } } } } } }, { files: "components" });
    expect(errors(r)).toEqual([]);
    const f = files(r);
    expect(f["theme.css"]).toMatch(/\.df-cq-card/);
    expect(f["components/panel.css"]).not.toMatch(/cq-card/);
    expect(f["components/panel.css"]).toMatch(/container/);
  });
  it.todo("structural rules, once they print, keep a component-less pass and stay in theme.css (L7)");
});

// M2: every example and golden, forced colors on and off: the files together hold the single file's rules (exploded per selector), and the order per (layer, subject, property) inside a file matches
const dir = "/Users/petyosv/Projects/Lab/refract/notes/scratch/subsystem-examples";
const examples = (() => {
  try {
    return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && !["check", "node_modules"].includes(d.name)).flatMap((d) => readdirSync(join(dir, d.name)).filter((f) => /^\d\d.*\.ts$/.test(f)).map((f) => join(dir, d.name, f)));
  } catch {
    return [] as string[];
  }
})();
const sources = [golden("theme", "theme.ts"), golden("extras", "theme", "extras.ts"), golden("structures", "theme", "structures.ts"), ...examples];
const splitSel = (s: string): string[] => {
  const out: string[] = [];
  let d = 0, cur = "";
  for (const ch of s) {
    if (ch === "(" || ch === "[") d++;
    if (ch === ")" || ch === "]") d--;
    if (ch === "," && d === 0) { out.push(cur.trim()); cur = ""; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
};
interface Line { at: string; sel: string; decl: string; file: string; i: number }
const explode = (text: string, file: string): Line[] => {
  const out: Line[] = [];
  let i = 0;
  for (const l of canonCss(text).slice(1)) {
    const [at, sel, ...rest] = l.split(" | ");
    if (sel === undefined) continue;
    for (const x of splitSel(sel)) out.push({ at: at!, sel: x, decl: rest.join(" | "), file, i: i++ });
  }
  return out;
};
const key = (l: Line): string => `${l.at} | ${l.sel} | ${l.decl}`;
const SKIP = { skip: ["keyframes", "animation", "transition", "gradient"] };
describe("corpus: split files equal the single file", () => {
  it.each(sources.map((f) => [f.replace(/^.*(subsystem-examples|golden)\//, ""), f] as const))("%s", async (_name, file) => {
    let mod: R;
    try {
      mod = (await import(/* @vite-ignore */ pathToFileURL(file).href)) as R;
    } catch {
      return; // a file that does not load alone is not a theme of this corpus
    }
    for (const t of Object.values<R>(mod)) {
      if (t === null || typeof t !== "object" || !("components" in t)) continue;
      for (const forcedColors of [true, false]) {
        const one = files(await run(t, { ...SKIP, forcedColors }));
        const sp = files(await run(t, { ...SKIP, forcedColors, files: "components" }));
        if (one["theme.css"] === undefined) continue;
        const comps = Object.keys(sp).filter((k) => k.startsWith("components/") && k.endsWith(".css"));
        const A = explode(one["theme.css"], "one");
        const B = ["theme.css", ...comps].flatMap((k) => explode(sp[k]!, k));
        const count = (ls: Line[]): string[] => ls.map(key).sort();
        expect(count(B)).toEqual(count(A));
        const pos = new Map<string, number>();
        for (const l of A) if (!pos.has(key(l))) pos.set(key(l), l.i);
        const subject = (sel: string): string => sel.match(/\.[\w-]+/g)?.at(-1) ?? sel;
        const groups = new Map<string, Line[]>();
        for (const l of B) groups.set(`${l.file}|${/@layer ([\w.-]+)/.exec(l.at)?.[1] ?? ""}|${subject(l.sel)}|${l.decl.split(":")[0]}`, [...(groups.get(`${l.file}|${/@layer ([\w.-]+)/.exec(l.at)?.[1] ?? ""}|${subject(l.sel)}|${l.decl.split(":")[0]}`) ?? []), l]);
        for (const [g, ls] of groups) {
          const at = ls.map((l) => pos.get(key(l)) ?? -1);
          for (let i = 1; i < at.length; i++) expect(at[i]!, g).toBeGreaterThanOrEqual(at[i - 1]!);
        }
      }
    }
  }, 120000);
});
