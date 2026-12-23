// Step 224 (M1.T7.S17): `refract migrate` reads a file written to 0.1's profile (version 1) back to the 0.1 raw theme it was written from, and migrates that theme as any 0.1 theme; a modifier marked
// `as: "themes"` is one child theme per non-default context. The v1 files are what 0.1's real writer wrote (`golden/generate-v1.cjs`, from invented themes), and `read-0.1.json` is what 0.1's real reader read from
// them: the port in `src/v1` must read the same (this test never reads the 0.1 library).
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { runMigrate } from "../src/index.ts";
import { probeV1 } from "../src/v1/read.ts";
import type { V1Read } from "../src/v1/read.ts";

type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const HERE = `${__dirname}/`;
const FIX = join(HERE, "fixtures/0.1/v1");
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const json = (...p: string[]): Dict => JSON.parse(readFileSync(join(FIX, ...p), "utf8")) as Dict;
/** A project folder holding a fixture folder's files (and the extra ones). */
function project(from: string, extra: Record<string, string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), "refract-migrate-v1-"));
  made.push(dir);
  cpSync(join(FIX, from), dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "acme-web", type: "module" }));
  for (const [n, t] of Object.entries(extra)) writeFileSync(join(dir, n), t);
  return dir;
}
const run = async (cwd: string, ...args: string[]): Promise<{ code: number; out: string; err: string }> => {
  let out = "";
  let err = "";
  const code = await runMigrate(args, { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
  return { code, out, err };
};
const read = (dir: string, f: string): Dict => JSON.parse(readFileSync(join(dir, f), "utf8")) as Dict;
const v1Of = (path: string): V1Read => {
  const p = probeV1(path, { project: dirname(path) });
  if (p.kind !== "v1") throw new Error(`${path} read as ${p.kind}${p.kind === "error" ? `: ${p.problem}` : ""}`);
  return p.read;
};
/** The items of a `--json` run without the ones a v1 file adds. */
const sameItems = (items: Dict[]): Dict[] => items.filter((i) => !(i.path === "(theme)" && i.kind === "done" && /profile \(version 1\)/.test(i.what)) && i.path !== "(generated tokens)" && !(i.kind === "rename" && /^theme\..*\.json$/.test(i.path)) && !/^\$/.test(i.path)).map((i) => ({ kind: i.kind, path: i.path, what: i.what, fix: i.fix, entries: i.entries }));

describe("the port reads a v1 file as 0.1's own reader read it", () => {
  for (const [name, file] of [["single", "tokens.json"], ["modes", "resolver.json"], ["rich", "resolver.json"], ["themes", "resolver.json"]] as const) {
    it(name, () => {
      const r = v1Of(join(FIX, name, file));
      const want = json(name, "read-0.1.json");
      // single: the file of the raw theme alone; the others hold { raw, themes }
      expect(r.raw).toEqual(want["raw"] ?? want);
      const themes: Dict = {};
      for (const c of r.contexts) (themes[c.modifier] ??= {})[c.context] = c.partial;
      expect(themes).toEqual(want["themes"] ?? {});
    });
  }
  it("a profile token it generated is listed, not compared", () => {
    const r = v1Of(join(FIX, "single", "tokens.json"));
    expect(r.report.generated.length).toBeGreaterThan(0);
    expect(r.report.generated).toContain("colors.ink.light");
  });
});

describe("1. a v1 single file migrates to the theme its 0.1 theme migrates to", () => {
  // a v1 file with a dark context carries 0.1's top-level `modes` list, which migrate lists as not built yet (the same for the 0.1 theme itself: S14), so core's check names it; `rich` is a theme whose effects and
  // globals migrate does not convert whole yet: the v1 file and the 0.1 theme must still give the same result and the same items, and the errors are the ones the 0.1 theme has
  const CODE: Record<string, number> = { single: 0, modes: 1, rich: 1 };
  const ERRORS: Record<string, string[]> = { single: [], modes: ["modes"], rich: ["effects.shadow.base[0].color", "effects.shadow.variants", "effects.transitions", "globals.preset", "globals.elements.a.color", "globals.elements.a.textDecoration", "globals.elements.a.states", "globals.elements.a.responsive", "globals.elements.a.variants", "modes"] };
  for (const name of ["single", "modes", "rich"]) {
    it(name, async () => {
      const file = name === "single" ? "tokens.json" : "resolver.json";
      const dir = project(name);
      const v = await run(dir, file, "--json", "--out", "from-v1.json");
      expect(v.code, v.out + v.err.slice(0, 600)).toBe(CODE[name]);
      const envV = JSON.parse(v.out) as Dict;
      const dir01 = project(name);
      const o = await run(dir01, "source-0.1.json", "--json", "--out", "from-0.1.json");
      expect(o.code, o.out + o.err).toBe(CODE[name]);
      const envO = JSON.parse(o.out) as Dict;
      const a = read(dir, "from-v1.json");
      const b = read(dir01, "from-0.1.json");
      // a v1 file holds the raw theme as the profile reads it: a bare colour string is `{ base }` there, a property with the default tones is `{ base }` too; the written themes are equal once both are read the way 0.1's reader reads the file
      const viaReader = project(name);
      writeFileSync(join(viaReader, "read.json"), JSON.stringify(json(name, "read-0.1.json")["raw"] ?? json(name, "read-0.1.json")));
      const r = await run(viaReader, "read.json", "--json", "--out", "from-reader.json");
      expect(r.code, r.out + r.err).toBe(CODE[name]);
      expect(a).toEqual(read(viaReader, "from-reader.json"));
      expect(sameItems(envV.result.items)).toEqual(sameItems((JSON.parse(r.out) as Dict).result.items));
      // and the 0.1 theme itself: the same theme once the profile's own normal form is not told apart (a v1 file's property is always the object form)
      // the profile writes a number as rem and a colour as hex, so the 0.1 theme itself is only compared where the file reads back to it (single, and its items); every case is compared whole with what 0.1's reader read
      if (name === "single") {
        expect(a).toEqual(b);
        expect(sameItems(envV.result.items)).toEqual(sameItems(envO.result.items));
      }
      // it builds
      const built = await build(a as never, { prefix: "df", adapters: [] } as never, { json: true } as never);
      expect(built.messages.filter((m) => m.level === "error").map((m) => m.path)).toEqual(ERRORS[name]);
    });
  }
});

describe("2. a v1 resolver with an as: themes modifier is a base and a child per context", () => {
  it("writes the base, theme.acme.json and theme.globex.json that extend it; each builds", async () => {
    const dir = project("themes");
    const r = await run(dir, "resolver.json", "--json");
    expect(r.code, r.out + r.err).toBe(0);
    const env = JSON.parse(r.out) as Dict;
    expect(env.result.children).toEqual(["theme.acme.json", "theme.globex.json"]);
    const base = read(dir, "theme.json");
    for (const c of ["acme", "globex"]) {
      const child = read(dir, `theme.${c}.json`);
      expect(child["extends"]).toBe("./theme.json");
      // the child holds what the context changed, and no 0.1 default
      expect(Object.keys(child).sort()).toEqual(["colors", "extends", "format", ...(c === "acme" ? ["typography"] : ["layout"])].sort());
      const b = await build(child as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [], file: join(dir, `theme.${c}.json`), load: async () => ({ theme: base, format: "json" }) } as never);
      expect(b.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
    }
    // one rename per child, and the coverage row counts them
    const renames = (env.result.items as Dict[]).filter((i) => i.kind === "rename");
    expect(renames.map((i) => i.what)).toEqual([expect.stringContaining("the `brand` context `acme` is now a child theme"), expect.stringContaining("the `brand` context `globex` is now a child theme")]);
    const report = readFileSync(join(dir, "migrate-report.md"), "utf8");
    expect(report).toMatch(/\| child themes \|[^\n]*converted \(2\)/);
    // a second run refuses and keeps the files; --force writes the same bytes
    const again = await run(dir, "resolver.json");
    expect(again.code).toBe(2);
    expect(again.err).toContain("exists");
    const before = readFileSync(join(dir, "theme.acme.json"), "utf8");
    expect((await run(dir, "resolver.json", "--force")).code).toBe(0);
    expect(readFileSync(join(dir, "theme.acme.json"), "utf8")).toBe(before);
  });

  it("a child over the base is the theme 0.1's extendTheme made of the base and the context's partial", async () => {
    const dir = project("themes");
    expect((await run(dir, "resolver.json")).code).toBe(0);
    const want = json("themes", "read-0.1.json");
    // 0.1's merge of the two (objects merge to any depth, values replace)
    const merge = (a: Dict, p: Dict): Dict => {
      const out: Dict = { ...a };
      for (const [k, v] of Object.entries(p)) out[k] = typeof v === "object" && v !== null && !Array.isArray(v) && typeof a[k] === "object" && a[k] !== null && !Array.isArray(a[k]) ? merge(a[k], v as Dict) : v;
      return out;
    };
    for (const c of ["acme", "globex"]) {
      const merged01 = merge(want.raw, v1Of(join(dir, "resolver.json")).contexts.find((x) => x.context === c)!.partial);
      const mergedDir = mkdtempSync(join(tmpdir(), "refract-migrate-v1-"));
      made.push(mergedDir);
      writeFileSync(join(mergedDir, "merged.json"), JSON.stringify(merged01));
      expect((await run(mergedDir, "merged.json", "--out", "whole.json")).code).toBe(0);
      const whole = await build(read(mergedDir, "whole.json") as never, { prefix: "df", adapters: [] } as never, { json: true } as never);
      const child = await build(read(dir, `theme.${c}.json`) as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [], file: join(dir, `theme.${c}.json`), load: async () => ({ theme: read(dir, "theme.json"), format: "json" }) } as never);
      const tokens = (b: Awaited<ReturnType<typeof build>>): Dict => Object.fromEntries(((b.model as unknown as { tokens: { path: string; computed?: unknown }[] }).tokens ?? []).map((t) => [t.path, JSON.stringify(t.computed)]));
      expect(tokens(child)).toEqual(tokens(whole));
    }
  });
});

describe("3. what is not a v1 file", () => {
  it("a DTCG file without the profile is not a 0.1 theme: exit 2 naming refract import", async () => {
    const dir = project("single", { "plain.tokens.json": JSON.stringify({ color: { ink: { $type: "color", $value: "#111111" } } }) });
    const r = await run(dir, "plain.tokens.json");
    expect(r.code).toBe(2);
    expect(r.err).toContain("not a 0.1 theme");
    expect(r.err).toContain("refract import");
    expect(existsSync(join(dir, "theme.json"))).toBe(false);
  });
  it("a resolver whose token file names a missing file is a usage error naming it", async () => {
    const dir = project("themes");
    rmSync(join(dir, "acme.tokens.json"));
    const r = await run(dir, "resolver.json");
    expect(r.code).toBe(2);
    expect(r.err).toContain("acme.tokens.json");
    expect(existsSync(join(dir, "theme.json"))).toBe(false);
  });
  it("a context that adds a token is refused as 0.1 refused it, and nothing is written", async () => {
    const dir = project("themes");
    const acme = read(dir, "acme.tokens.json");
    acme["colors"]["added"] = { $root: { $type: "color", $value: "#ffffff" } };
    writeFileSync(join(dir, "acme.tokens.json"), JSON.stringify(acme));
    const r = await run(dir, "resolver.json");
    expect(r.code).toBe(2);
    expect(r.err).toContain("adds colors.added.$root");
    expect(existsSync(join(dir, "theme.json"))).toBe(false);
  });
  it("--out names where the base goes, the children go beside it", async () => {
    const dir = project("themes");
    mkdirSync(join(dir, "out"));
    const r = await run(dir, "resolver.json", "--out", "out/web.json");
    expect(r.code, r.err).toBe(0);
    expect(read(dir, "out/web.acme.json")["extends"]).toBe("./web.json");
    expect(existsSync(join(dir, "out", "migrate-report.md"))).toBe(true);
  });
});

describe("4. what a v1 file holds that is listed, not converted", () => {
  it("descriptions, deprecations and other tools' extensions are listed once each, with where; 0.1's own warnings are items; nothing is silent", async () => {
    const tokens = json("single", "tokens.json");
    tokens["$description"] = "Acme web tokens";
    tokens["colors"]["brand"]["$description"] = "The brand colour";
    tokens["colors"]["brand"]["soft"]["$deprecated"] = "use brand";
    tokens["colors"]["brand"]["$root"]["$extensions"] = { "com.acme.figma": { id: "1:2" } };
    tokens["colors"]["vendor"] = { $root: { $type: "color", $value: "{palette.vendor}" } };
    const dir = project("single", { "tokens.json": JSON.stringify(tokens) });
    const r = await run(dir, "tokens.json", "--json");
    expect(r.code, r.out + r.err).toBeLessThanOrEqual(1);
    const items = (JSON.parse(r.out) as Dict).result.items as Dict[];
    const dropped = Object.fromEntries(items.filter((i) => i.kind === "dropped").map((i) => [i.path, i.what]));
    expect(Object.keys(dropped).sort()).toEqual(["$deprecated", "$description", "$extensions"]);
    expect(dropped["$description"]).toContain("tokens.json: (document)");
    expect(dropped["$description"]).toContain("tokens.json: colors.brand");
    expect(dropped["$deprecated"]).toContain("colors.brand.soft");
    expect(dropped["$extensions"]).toContain("com.acme.figma");
    // an alias to a token another file owns is 0.1's own warning (alias-unresolved), as a line of the report
    expect(items.some((i) => i.kind === "check" && i.path === "colors.vendor.$root" && /alias-unresolved/.test(i.what))).toBe(true);
    // the generated tokens are one line: they are made by the rule, not read, and the file's values are not compared
    const gen = items.find((i) => i.path === "(generated tokens)")!;
    expect(gen.kind).toBe("done");
    expect(gen.entries).toContain("colors.ink.light");
    // the report says it all, and the coverage table has the cut row
    const report = readFileSync(join(dir, "migrate-report.md"), "utf8");
    expect(report).toContain("dropped: $description");
    expect(report).toMatch(/\| other 0\.1 keys \|[^\n]*cut \(3\)/);
  });

  it("a v1 file is read for --draft-axes and --axes as the 0.1 theme it is, and the children are placed on the axes", async () => {
    const dir = project("themes");
    const d = await run(dir, "resolver.json", "--draft-axes");
    expect(d.code, d.err).toBe(0);
    expect(Object.keys(read(dir, "axes.json"))).toEqual(["card"]);
    const r = await run(dir, "resolver.json", "--axes", "axes.json");
    expect(r.code, r.out + r.err).toBe(0);
    expect(existsSync(join(dir, "theme.acme.json"))).toBe(true);
  });

  it("--out theme.ts writes the base and the children as TS, each child extending the base file", async () => {
    const dir = project("themes");
    const r = await run(dir, "resolver.json", "--out", "theme.ts");
    expect(r.code, r.out + r.err).toBe(0);
    expect(readFileSync(join(dir, "theme.acme.ts"), "utf8")).toContain('extends: "./theme.ts"');
    expect(existsSync(join(dir, "theme.globex.ts"))).toBe(true);
  });

  it("a context name a file name does not keep is written with -, and two modifiers' contexts of one name take the modifier's name", async () => {
    const dir = project("themes");
    const resolver = read(dir, "resolver.json");
    resolver["modifiers"]["brand"]["contexts"] = { default: [], "acme co": [{ $ref: "acme.tokens.json" }], globex: [{ $ref: "globex.tokens.json" }] };
    writeFileSync(join(dir, "resolver.json"), JSON.stringify(resolver));
    const a = await run(dir, "resolver.json", "--json");
    expect(a.code, a.out + a.err).toBe(0);
    expect((JSON.parse(a.out) as Dict).result.children).toEqual(["theme.acme-co.json", "theme.globex.json"]);
    expect(((JSON.parse(a.out) as Dict).result.items as Dict[]).find((i) => i.kind === "rename")!.what).toContain("written with -");

    const dir2 = project("themes");
    const two = read(dir2, "resolver.json");
    two["modifiers"]["region"] = { $extensions: two["modifiers"]["brand"]["$extensions"], default: "default", contexts: { default: [], globex: [{ $ref: "globex.tokens.json" }] } };
    two["resolutionOrder"].push({ $ref: "#/modifiers/region" });
    writeFileSync(join(dir2, "resolver.json"), JSON.stringify(two));
    const b = await run(dir2, "resolver.json", "--json");
    expect(b.code, b.out + b.err).toBe(0);
    expect((JSON.parse(b.out) as Dict).result.children).toEqual(["theme.acme.json", "theme.brand.globex.json", "theme.region.globex.json"]);
  });
});


// ---- the review of step 224 (finding numbers are the review's) ----
const KEY = "com.theme-registry.refract.profile";
const edit = (dir: string, file: string, fn: (d: Dict) => void): void => {
  const d = read(dir, file);
  fn(d);
  writeFileSync(join(dir, file), JSON.stringify(d));
};
const itemsOf = (r: { out: string }): Dict[] => (JSON.parse(r.out) as Dict).result.items as Dict[];
const dropped = (items: Dict[], path: string): Dict[] => items.filter((i) => i.kind === "dropped" && i.path === path);

describe("5. review: what a context says beyond its token values (1)", () => {
  it("a themes context's responsive override and type scale reach the child; nothing of them is lost", async () => {
    const dir = project("deep");
    const r = await run(dir, "resolver.json", "--json");
    expect(r.code).toBeLessThanOrEqual(1);
    const acme = read(dir, "theme.acme.json");
    // the scale ratio and the responsive override of xl are what acme.tokens.json says, though no token value of them changed
    expect(acme["typography"]["fontSize"]["scale"]["ratio"]).toBe("golden");
    expect(JSON.stringify(acme["layout"]["spacing"]["xl"])).toContain("64");
    expect(itemsOf(r).filter((i) => i.kind === "dropped" && /context/.test(i.what))).toEqual([]);
  });

  it("a mode context that changes more than token values lists each property and the context", async () => {
    const dir = project("deep");
    edit(dir, "dark.tokens.json", (d) => {
      d["layout"] = { spacing: { xl: { $type: "dimension", $value: { value: 32, unit: "px" }, $extensions: { [KEY]: { responsive: [{ breakpoint: "lg", query: "exact", $value: { value: 56, unit: "px" } }] } } } } };
    });
    const r = await run(dir, "resolver.json", "--json");
    const hit = dropped(itemsOf(r), "layout.spacing");
    expect(hit).toHaveLength(1);
    expect(hit[0]!["what"]).toContain("`mode` context `dark` (a mode)");
  });
});

describe("6. review: metadata, unused sets and modifiers (2, 3)", () => {
  it("a resolver's name and descriptions, an inline source's metadata and the sets the order does not use are listed", async () => {
    const dir = project("deep");
    edit(dir, "resolver.json", (d) => {
      d["name"] = "acme tokens";
      d["description"] = "the acme theme";
      d["sets"]["base"]["description"] = "the base";
      d["modifiers"]["brand"]["description"] = "the brand";
      d["modifiers"]["brand"]["contexts"]["globex"].push({ colors: { $description: "inline" } });
      d["sets"]["spare"] = { sources: [{ $ref: "spare.tokens.json" }] };
      d["modifiers"]["density"] = { default: "a", contexts: { a: [], compact: [{ $ref: "compact.tokens.json" }] } };
    });
    const r = await run(dir, "resolver.json", "--json");
    expect(r.code).toBeLessThanOrEqual(1);
    const items = itemsOf(r);
    expect(dropped(items, "name")[0]!["what"]).toContain("resolver.json: (resolver)");
    const desc = String(dropped(items, "$description")[0]!["what"]);
    for (const at of ["resolver.json: (resolver)", "resolver.json: sets.base", "resolver.json: modifiers.brand", "resolver.json: modifiers.brand.contexts.globex[1].colors"]) expect(desc).toContain(at);
    // the files of the unused ones are never read (they are not there), and are named as not read
    expect(dropped(items, "sets.spare")[0]!["what"]).toContain("spare.tokens.json, which were not read");
    expect(dropped(items, "modifiers.density")).toHaveLength(1);
    const line = items.find((i) => i.path === "(theme)" && i.kind === "done")!;
    expect(line["what"]).not.toContain("spare");
    expect(line["what"]).toContain("base.tokens.json, dark.tokens.json");
  });
});

describe("7. review: generated tokens and what 0.1 refused (4, 5)", () => {
  it("a generated token the rule does not make is listed with 0.1's meaning, and 0.1 said the same", async () => {
    expect((json("unproduced", "read-0.1.json")["diagnostics"] as Dict[]).find((d) => d["path"] === "colors.brand.700")!["code"]).toBe("generated-not-produced");
    const dir = project("unproduced");
    const r = await run(dir, "tokens.json", "--json");
    expect(r.code, r.out + r.err).toBe(0);
    const g = itemsOf(r).filter((i) => i.path === "(generated tokens)");
    expect(g.map((i) => i.kind).sort()).toEqual(["done", "dropped"]);
    const lost = g.find((i) => i.kind === "dropped")!;
    expect(lost["entries"]).toEqual(["colors.brand.700"]);
    expect(lost["what"]).toContain("generated-not-produced");
    expect(g.find((i) => i.kind === "done")!["entries"]).not.toContain("colors.brand.700");
  });

  it("every generated token is named, however many (no cap)", async () => {
    const dir = project("deep");
    const r = await run(dir, "resolver.json", "--json");
    const done = itemsOf(r).find((i) => i.path === "(generated tokens)" && i.kind === "done")!;
    expect(done["entries"]).toHaveLength(29);
    expect(JSON.stringify(done["entries"])).not.toContain("more");
  });

  it("a derived variant whose source is `text` is a line saying 0.1 could not read it, beside the unmigrated one", async () => {
    expect(json("refused", "read-0.1.json")["error"]).toContain('unknown source "text"');
    const dir = project("refused");
    const r = await run(dir, "tokens.json", "--json");
    const items = itemsOf(r);
    const said = items.find((i) => i.path === "colors.brand.variants.soft")!;
    expect(said["kind"]).toBe("check");
    expect(said["what"]).toContain("0.1 could not read this property");
    expect(said["what"]).toContain('unknown source \\"text\\"'.replace(/\\/g, ""));
    // migrate converts the property (it has no unmigrated line for it here), so the one line is the whole warning
    expect(items.some((i) => i.kind === "unmigrated" && /^colors\.brand/.test(i.path))).toBe(false);
  });
});

describe("8. review: a token file the resolver names (6)", () => {
  /** root/ has package.json; the resolver and its files are in root/sub/ (the project's folder is root). */
  function nested(): { root: string; sub: string } {
    const root = mkdtempSync(join(tmpdir(), "refract-migrate-v1-"));
    made.push(root);
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "acme-web", type: "module" }));
    mkdirSync(join(root, "sub"));
    cpSync(join(FIX, "themes"), join(root, "sub"), { recursive: true });
    return { root, sub: join(root, "sub") };
  }
  it("a file above the resolver's folder, inside the project, is read and said; the report names no absolute path", async () => {
    const { root, sub } = nested();
    writeFileSync(join(root, "shared.tokens.json"), readFileSync(join(sub, "acme.tokens.json")));
    edit(sub, "resolver.json", (d) => {
      d["modifiers"]["brand"]["contexts"]["acme"] = [{ $ref: "../shared.tokens.json" }];
    });
    const r = await run(sub, "resolver.json", "--json");
    expect(r.code, r.out + r.err).toBe(0);
    expect(itemsOf(r).some((i) => i.kind === "check" && /outside its folder/.test(i.what) && i.path === "shared.tokens.json")).toBe(true);
    expect(readFileSync(join(sub, "migrate-report.md"), "utf8")).not.toContain(root);
  });

  it("an absolute path inside the project is read and shown from the project; one outside it, or above it, is refused with exit 2 and no content", async () => {
    const { root, sub } = nested();
    edit(sub, "resolver.json", (d) => {
      d["modifiers"]["brand"]["contexts"]["acme"] = [{ $ref: join(sub, "acme.tokens.json") }];
    });
    const ok = await run(sub, "resolver.json");
    expect(ok.code, ok.out + ok.err).toBe(0);
    expect(readFileSync(join(sub, "migrate-report.md"), "utf8")).not.toContain(root);

    const outside = mkdtempSync(join(tmpdir(), "refract-migrate-v1-"));
    made.push(outside);
    writeFileSync(join(outside, "secret.json"), "TOP-SECRET-TEXT not json");
    for (const ref of [join(outside, "secret.json"), "../../" + outside.split("/").slice(-1)[0] + "/secret.json"]) {
      edit(sub, "resolver.json", (d) => {
        d["modifiers"]["brand"]["contexts"]["acme"] = [{ $ref: ref }];
      });
      const r = await run(sub, "resolver.json", "--force");
      expect(r.code).toBe(2);
      expect(r.err).toContain("outside the project folder");
      expect(r.err + r.out).not.toContain("TOP-SECRET");
      expect(r.err).not.toContain(outside);
    }
    // inside the project but not JSON: the target's text is not echoed
    writeFileSync(join(root, "notes.txt"), "TOP-SECRET-TEXT not json");
    edit(sub, "resolver.json", (d) => {
      d["modifiers"]["brand"]["contexts"]["acme"] = [{ $ref: "../notes.txt" }];
    });
    const bad = await run(sub, "resolver.json", "--force");
    expect(bad.code).toBe(2);
    expect(bad.err).toContain("is not valid JSON");
    expect(bad.err).not.toContain("TOP-SECRET");
  });

  it("a ref into part of a file gets 0.1's message", async () => {
    const dir = project("themes");
    edit(dir, "resolver.json", (d) => {
      d["sets"]["base"]["sources"] = [{ $ref: "base.tokens.json#/colors" }];
    });
    const r = await run(dir, "resolver.json");
    expect(r.code).toBe(2);
    expect(r.err).toContain("references into part of a file aren't supported; reference the whole file");
  });
});

describe("9. review: ease of use", () => {
  it("--help says a v1 file and a DTCG file", async () => {
    const r = await run(project("single"), "--help");
    expect(r.out).toContain("profile");
    expect(r.out).toContain("refract import");
  });

  it("the parent's own check lines are one line in each child, and the exit code still says the children have errors", async () => {
    const dir = project("deep");
    const r = await run(dir, "resolver.json", "--json");
    const items = itemsOf(r);
    for (const c of ["acme", "globex", "initech"]) {
      const file = `theme.${c}.json`;
      expect(items.filter((i) => i.source.file === file && (i.kind === "check" || i.kind === "unmigrated") && ["modes", "components"].includes(i.path))).toEqual([]);
      expect(items.some((i) => i.kind === "done" && i.path === file && /same 2 check lines as the base \(modes, components\)/.test(i.what))).toBe(true);
    }
    expect(r.code).toBe(1);
  });

  it("a token file with a resolver beside it says so; a `.tokens` file is read; a context file alone is sent to refract import with the same hint", async () => {
    const dir = project("themes");
    const t = await run(dir, "base.tokens.json", "--json");
    expect(t.code, t.out + t.err).toBe(0);
    expect(itemsOf(t).some((i) => i.kind === "check" && /a resolver is beside it \(resolver\.json\): migrate the resolver for its modes and children/.test(i.what))).toBe(true);
    const x = project("single");
    writeFileSync(join(x, "ds.tokens"), readFileSync(join(x, "tokens.json")));
    const e = await run(x, "ds.tokens");
    expect(e.code, e.err).toBe(0);
    const c = await run(dir, "acme.tokens.json");
    expect(c.code).toBe(2);
    expect(c.err).toContain("refract import");
    expect(c.err).toContain("a resolver is beside it (resolver.json)");
  });
});

describe("10. review: a child over the base is the theme 0.1's merge made, per mode cell, with modes and tones", () => {
  it("each context's token objects (mode cells included) equal those of the whole 0.1 theme migrated", async () => {
    const want = json("deep", "read-0.1.json");
    const dir = project("deep");
    expect((await run(dir, "resolver.json")).code).toBeLessThanOrEqual(1);
    const fix = (t: Dict): Dict => {
      if (Array.isArray(t["modes"])) t["modes"] = { theme: ["light", "dark"] };
      return t;
    };
    const merge = (a: Dict, p: Dict): Dict => {
      const out: Dict = { ...a };
      for (const [k, v] of Object.entries(p)) out[k] = typeof v === "object" && v !== null && !Array.isArray(v) && typeof a[k] === "object" && a[k] !== null && !Array.isArray(a[k]) ? merge(a[k], v as Dict) : v;
      return out;
    };
    const strip = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (k, x) => (["loc", "file", "line", "column"].includes(k) ? undefined : x)));
    const tokens = (b: Awaited<ReturnType<typeof build>>): Dict => Object.fromEntries(((b.model as unknown as { tokens: { path: string }[] }).tokens ?? []).map((t) => [t.path, strip(t)]));
    const base = fix(read(dir, "theme.json"));
    for (const c of ["acme", "globex", "initech"]) {
      const whole = mkdtempSync(join(tmpdir(), "refract-migrate-v1-"));
      made.push(whole);
      writeFileSync(join(whole, "merged.json"), JSON.stringify(merge(want.raw, v1Of(join(dir, "resolver.json")).contexts.find((x) => x.context === c)!.partial)));
      expect((await run(whole, "merged.json", "--out", "whole.json")).code).toBeLessThanOrEqual(1);
      const w = await build(fix(read(whole, "whole.json")) as never, { prefix: "df", adapters: [] } as never, { json: true } as never);
      const k = await build(fix(read(dir, `theme.${c}.json`)) as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [], file: join(dir, `theme.${c}.json`), load: async () => ({ theme: base, format: "json" }) } as never);
      expect(w.model, c).toBeDefined();
      expect(k.model, c).toBeDefined();
      const tk = tokens(k);
      const tw = tokens(w);
      expect(Object.keys(tk).length).toBeGreaterThan(30);
      expect(tk).toEqual(tw);
    }
  });
});
