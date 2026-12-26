// The resolved config (ADR 0006 decisions 2 and 3, ADR 0010 decisions 11 and 12; plan M1.T2.S12, step 95): defaults, the prefix rule, folders, aliases, packages and links,
// short forms, per-instance rows, `build --only`, and the build-config examples resolved for real (clean, and mutated to the errors their comments promise).
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { loadConfig } from "../src/cli/config";
import { CONFIG_DEFAULTS, LEGACY_OPTIONS, checkConfig, legacyMessage, legacyOption, resolveConfig } from "../src/config";
import type { RefractConfig, ResolveOptions } from "../src/config";
import { FALLBACK_PREFIX, LINK_NAME, normalizeFolder, prefixFromPackageName } from "../src/core/config/index";
import { CODES } from "../src/core/messages/codes";
import type { Message } from "../src/core/messages/index";

const codes = (ms: Message[]): string[] => ms.map((m) => m.code);
const acme: ResolveOptions = { packageJson: { name: "acme-web" } };
/** Resolves a config that must have no error; returns the resolved config. */
const ok = (w: RefractConfig | undefined, o: ResolveOptions = acme) => {
  const r = resolveConfig(w, o);
  expect(r.messages.filter((m) => m.level === "error"), "no error").toEqual([]);
  return r.config!;
};
const bad = (w: RefractConfig, o: ResolveOptions = acme): Message[] => {
  const r = resolveConfig(w, o);
  expect(r.config, "no resolved config on an error").toBeUndefined();
  return r.messages.filter((m) => m.level === "error");
};

describe("95a. defaults, no config, the prefix rule, strictTokens", () => {
  it("no config (undefined or {}) is the defaults table: one theme, css, ./refract/, @refract-theme", () => {
    for (const w of [undefined, {}]) {
      const c = ok(w);
      expect(c).toMatchObject({ strategy: "composed", root: ":root", out: "./refract", alias: "@refract-theme", strictTokens: true, additions: "note", brands: "mode", content: [], contentDefault: true, prefix: "acme", prefixFrom: "package" });
      expect(c.themes).toEqual([{ name: "theme", theme: "./theme.ts", kind: "unscoped", include: ["src/**/*.theme.ts"], includeDefault: true, linked: false, additions: "note", brands: "mode", messages: {}, out: "./refract", alias: "@refract-theme" }]);
      expect(c.adapters).toEqual([{ use: "css", name: "css", first: true, subpath: "", themes: ["theme"], minify: false, tokens: "used", options: {} }]);
      expect(c).not.toHaveProperty("link");
      expect(c).not.toHaveProperty("package");
      expect(c).not.toHaveProperty("budget");
    }
  });
  it("the defaults come from the one table", () => {
    const c = ok({});
    expect([c.strategy, c.root, c.alias, c.strictTokens, c.additions, c.brands]).toEqual([CONFIG_DEFAULTS.strategy, CONFIG_DEFAULTS.root, CONFIG_DEFAULTS.alias, CONFIG_DEFAULTS.strictTokens, CONFIG_DEFAULTS.additions, CONFIG_DEFAULTS.brands]);
    expect(c.out).toBe(normalizeFolder(CONFIG_DEFAULTS.out!));
  });
  it("the default theme file is the one the build found (theme.json)", () => {
    const c = ok({}, { ...acme, defaultTheme: "./theme.json" });
    expect(c.themes[0]).toMatchObject({ name: "theme", theme: "./theme.json" });
  });
  it("what is written wins over the table", () => {
    const c = ok({ strategy: "atomic", root: ":host", out: "./styles/theme", alias: "@theme", strictTokens: false, fontsBase: "https://cdn.example.com/fonts", budget: { css: "1kB" }, messages: { "shape.near-key": "off" } });
    expect(c).toMatchObject({ strategy: "atomic", root: ":host", out: "./styles/theme", alias: "@theme", strictTokens: false, fontsBase: "https://cdn.example.com/fonts", budget: { css: "1kB" }, messages: { "shape.near-key": "off" } });
    expect(c.themes[0]).toMatchObject({ out: "./styles/theme", alias: "@theme" });
  });
  it("strictTokens is on unless it is false", () => {
    expect(ok({}).strictTokens).toBe(true);
    expect(ok({ strictTokens: true }).strictTokens).toBe(true);
    expect(ok({ strictTokens: false }).strictTokens).toBe(false);
  });
  it("a config with an error in it returns its messages and no resolved config", () => {
    const r = resolveConfig({ prefx: "x" } as RefractConfig, acme);
    expect(r.config).toBeUndefined();
    expect(codes(r.messages)).toEqual(["shape.unknown-key"]);
    expect(resolveConfig({}, { ...acme, file: "/p/refract.config.ts" }).messages).toEqual([]);
    expect(resolveConfig({ prefx: "x" } as RefractConfig, { ...acme, file: "/p/refract.config.ts" }).messages[0]!.file).toBe("/p/refract.config.ts");
  });

  describe("the prefix rule", () => {
    it("a scoped name gives its scope, any other the part before its first hyphen", () => {
      for (const [n, p] of [["@acme/web", "acme"], ["acme-web", "acme"], ["acme", "acme"], ["acme-ui-kit", "acme"], ["@acme-corp/ui", "acme-corp"], ["my_app-x", "my_app"]] as const) {
        expect(prefixFromPackageName(n), n).toBe(p);
        expect(ok({}, { packageJson: { name: n } })).toMatchObject({ prefix: p, prefixFrom: "package" });
      }
    });
    it("the config's prefix wins, even over a profile prefix, and `` is unprefixed", () => {
      expect(ok({ prefix: "ds" }, { ...acme, profilePrefix: "fig" })).toMatchObject({ prefix: "ds", prefixFrom: "config" });
      expect(ok({ prefix: "" })).toMatchObject({ prefix: "", prefixFrom: "config" });
    });
    it("with none written, the theme's own profile prefix comes before the package name", () => {
      expect(ok({}, { ...acme, profilePrefix: "fig" })).toMatchObject({ prefix: "fig", prefixFrom: "profile" });
    });
    it("no package name and no prefix: `rf`, with a note that says so", () => {
      for (const o of [{}, { packageJson: undefined }, { packageJson: {} }, { packageJson: { name: "" } }]) {
        const r = resolveConfig({}, o);
        expect(r.config).toMatchObject({ prefix: FALLBACK_PREFIX, prefixFrom: "fallback" });
        expect(r.messages).toMatchObject([{ code: "config.prefix-fallback", level: "note" }]);
        expect(r.messages[0]!.problem).toContain('"rf"');
      }
      expect(FALLBACK_PREFIX).toBe("rf");
    });
    it("a package name that gives nothing usable is an error that asks for `prefix`; with `prefix` it resolves", () => {
      for (const n of ["3d-kit", "@/x", ".hidden", "my.org-x"]) {
        expect(prefixFromPackageName(n), n).toBeUndefined();
        const e = bad({}, { packageJson: { name: n } });
        expect(e).toMatchObject([{ code: "config.prefix-needed", path: "prefix" }]);
        expect(e[0]!.problem).toContain(JSON.stringify(n));
        expect(ok({ prefix: "ok" }, { packageJson: { name: n } }).prefix).toBe("ok");
      }
    });
  });

  describe("include and content are kept as written (the CLI reads both), with no notice", () => {
    it("content: kept as written, no notice (the CLI scans it, step 184)", () => {
      const r = resolveConfig({ content: ["./src/**/*.tsx"] }, acme);
      expect(r.messages).toEqual([]);
      expect(r.config!.content).toEqual(["./src/**/*.tsx"]);
    });
    it("include, on the entry it is on", () => {
      const r = resolveConfig({ themes: [{ theme: "./a.ts" }, { name: "b", theme: "./b.ts", include: ["./cards.ts"], out: "./b" }] }, acme);
      expect(r.messages).toEqual([]);
      expect(r.config!.themes[1]!.include).toEqual(["./cards.ts"]);
      expect(r.config!.themes[1]!.includeDefault).toBe(false);
      // an entry that writes none takes the default (Q1082); a written `include: []` turns it off; a scoped child never takes it
      expect(r.config!.themes[0]!.include).toEqual(["src/**/*.theme.ts"]);
      expect(r.config!.themes[0]!.includeDefault).toBe(true);
      // only the first unscoped entry (Q1085): a second entry with no include has none
      const two = resolveConfig({ themes: [{ theme: "./a.ts" }, { name: "b", theme: "./b.ts", out: "./b" }] }, acme).config!;
      expect(two.themes.map((t) => t.includeDefault)).toEqual([true, false]);
      expect(two.themes[1]!.include).toEqual([]);
      const off = resolveConfig({ themes: [{ theme: "./a.ts", include: [] }, { name: "i", theme: "./i.ts", route: "island" }] }, acme).config!;
      expect(off.themes.map((t) => [t.include, t.includeDefault])).toEqual([[[], false], [[], false]]);
    });
    it("content: written is not default; none written is the default", () => {
      expect(resolveConfig({ content: ["./a"] }, acme).config!.contentDefault).toBe(false);
      expect(resolveConfig({}, acme).config!.contentDefault).toBe(true);
      expect(resolveConfig({ content: [] }, acme).config).toMatchObject({ content: [], contentDefault: false });
    });
    it("an include entry is a non-empty string; a glob is as good as a path", () => {
      expect(resolveConfig({ themes: [{ theme: "./a.ts", include: ["src/**/*.theme.ts"] }] }, acme).messages).toEqual([]);
      expect(resolveConfig({ themes: [{ theme: "./a.ts", include: [""] }] }, acme).messages).toMatchObject([{ level: "error", path: "themes[0].include[0]" }]);
    });
  });

  describe("additions, brands and messages: top-level, per entry, passed through", () => {
    it("an entry's wins over the top; messages merge with the entry's over the config's", () => {
      const c = ok({ additions: "error", brands: "island", messages: { "shape.near-key": "off", "merge.addition": "note" }, themes: [{ theme: "./a.ts" }, { name: "b", theme: "./b.ts", additions: "note", brands: "mode", out: "./b", messages: { "shape.near-key": "warning" } }] });
      expect(c.themes[0]).toMatchObject({ additions: "error", brands: "island", messages: { "shape.near-key": "off", "merge.addition": "note" } });
      expect(c.themes[1]).toMatchObject({ additions: "note", brands: "mode", messages: { "shape.near-key": "warning", "merge.addition": "note" } });
    });
  });

  describe("out, alias, package, link", () => {
    it("the first unscoped theme takes the top-level out and alias; a further one defaults from its name", () => {
      const c = ok({ out: "./styles/theme", alias: "@theme", themes: ["./theme.ts", "./admin.ts"] });
      expect(c.themes.map((t) => [t.name, t.out, t.alias])).toEqual([["theme", "./styles/theme", "@theme"], ["admin", "./refract-admin", "@refract-admin"]]);
    });
    it("a further theme's own out, alias or package", () => {
      const c = ok({ themes: [{ name: "main", theme: "./theme.ts" }, { name: "kit", theme: "./kit.ts", package: "@acme/kit" }, { name: "docs", theme: "./docs.ts", out: "./site-theme", alias: "@site/theme" }, { name: "x", theme: "./x.ts", out: "./x-out" }] });
      expect(c.themes.map((t) => [t.name, t.out, t.alias, t.package])).toEqual([
        ["main", "./refract", "@refract-theme", undefined],
        ["kit", "./refract-kit", "@refract-kit", "@acme/kit"],
        ["docs", "./site-theme", "@site/theme", undefined],
        ["x", "./x-out", "@refract-x", undefined],
      ]);
    });
    it("folders are written in one form: ./a/b/, a/b and ./a/./b are one", () => {
      expect(normalizeFolder("a/b/")).toBe("./a/b");
      expect(normalizeFolder("./a/./b")).toBe("./a/b");
      expect(normalizeFolder("./a/../b")).toBe("./b");
      expect(normalizeFolder("./")).toBe(".");
      expect(normalizeFolder("../shared/theme")).toBe("../shared/theme");
      expect(ok({ out: "styles\\theme" }).out).toBe("./styles/theme");
    });
    it("a package at the top level is the first unscoped theme's", () => {
      const c = ok({ package: "@acme/theme", themes: ["./theme.ts", "./admin.ts"] });
      expect(c.package).toBe("@acme/theme");
      expect(c.themes[0]).toMatchObject({ package: "@acme/theme" });
      expect(c.themes[1]).not.toHaveProperty("package");
      expect(ok({ package: "@acme/theme", themes: [{ theme: "./a.ts", package: "@acme/own" }] }).themes[0]!.package).toBe("@acme/own");
    });
    it("link: true is @refractkit/manifest, a string names the package; only the first unscoped theme is linked, and its alias is that name", () => {
      for (const [link, name] of [[true, LINK_NAME], ["@acme/theme", "@acme/theme"]] as const) {
        const c = ok({ link, themes: ["./theme.ts", "./admin.ts"] });
        expect(c.link).toBe(name);
        expect(c.themes[0]).toMatchObject({ linked: true, alias: name });
        expect(c.themes[1]).toMatchObject({ linked: false, alias: "@refract-admin" });
      }
      expect(LINK_NAME).toBe("@refractkit/manifest");
    });
    it("link with the top-level package is an error naming both; link with the first theme's own package too; a later theme's package is allowed", () => {
      expect(bad({ link: true, package: "@acme/theme" })).toMatchObject([{ code: "config.link-package" }]);
      expect(bad({ link: true, themes: [{ theme: "./a.ts", package: "@acme/a" }] })).toMatchObject([{ code: "config.link-package", path: "themes[0].package" }]);
      expect(ok({ link: true, themes: ["./a.ts", { name: "b", theme: "./b.ts", package: "@acme/b" }] }).themes[1]!.package).toBe("@acme/b");
    });
    it("alias with link warns: the import name is the package's", () => {
      let r = resolveConfig({ link: true, alias: "@x" }, acme);
      expect(r.messages).toMatchObject([{ code: "config.alias-with-link", level: "warning", path: "alias" }]);
      expect(r.config!.themes[0]!.alias).toBe(LINK_NAME);
      r = resolveConfig({ link: "@a/b", themes: [{ theme: "./a.ts", alias: "@y" }] }, acme);
      expect(r.messages).toMatchObject([{ code: "config.alias-with-link", path: "themes[0].alias" }]);
    });
    it("an entry only adapter instances name needs no folder: it prints into the first theme's, under the instance's subpath", () => {
      const c = ok({ themes: [{ name: "web", theme: "./theme.ts" }, { name: "native", theme: "./native.ts" }], adapters: ["css", { use: "json", name: "json-native", theme: "native" }] });
      expect(c.themes[1]).toEqual(expect.objectContaining({ name: "native", builtBy: "web" }));
      expect(c.themes[1]).not.toHaveProperty("out");
      expect(c.themes[1]).not.toHaveProperty("alias");
      // the same entry with an out of its own has a folder
      const d = ok({ themes: [{ name: "web", theme: "./theme.ts" }, { name: "native", theme: "./native.ts", out: "./native-out" }], adapters: ["css", { use: "json", name: "json-native", theme: "native" }] });
      expect(d.themes[1]).toMatchObject({ out: "./native-out", alias: "@refract-native" });
    });
    it("a theme given as a raw object needs a name", () => {
      expect(bad({ themes: [{ theme: { colors: {} } }] })).toMatchObject([{ code: "config.theme-name-needed", path: "themes[0]" }]);
      expect(ok({ themes: [{ name: "raw", theme: { colors: {} } }] }).themes[0]).toMatchObject({ name: "raw", theme: { colors: {} } });
    });
  });

  describe("scoped children and shared folders", () => {
    it("an island or a mode child with package, out or alias is an error, one per key", () => {
      for (const route of ["island", "mode"] as const)
        for (const k of ["out", "alias", "package"] as const) {
          const e = bad({ themes: [{ name: "main", theme: "./theme.ts" }, { name: "kid", theme: "./kid.ts", route, [k]: "./x" }] });
          expect(e, `${route} ${k}`).toMatchObject([{ code: "config.scoped-output", path: `themes[1].${k}` }]);
          expect(e[0]!.problem).toContain("kid");
        }
      const e = bad({ themes: [{ name: "main", theme: "./theme.ts" }, { name: "kid", theme: "./kid.ts", route: "island", out: "./a", alias: "@a", package: "@a/b" }] });
      expect(codes(e)).toEqual(["config.scoped-output", "config.scoped-output", "config.scoped-output"]);
    });
    it("a scoped child with no theme that builds it is an error", () => {
      expect(bad({ themes: [{ name: "blue", theme: "./blue.ts", route: "island" }] })).toMatchObject([{ code: "config.scoped-output", path: "themes[0]" }]);
    });
    it("a scoped child prints into the first unscoped theme's output", () => {
      const c = ok({ themes: [{ name: "blue", theme: "./blue.ts", route: "island" }, { name: "main", theme: "./theme.ts" }, { name: "partner", theme: "./p.ts", route: "mode", selector: ".partner" }] });
      expect(c.themes[0]).toMatchObject({ kind: "island", builtBy: "main" });
      expect(c.themes[0]).not.toHaveProperty("out");
      expect(c.themes[2]).toMatchObject({ kind: "mode", selector: ".partner", builtBy: "main" });
      expect(c.themes[1]).toMatchObject({ kind: "unscoped", out: "./refract" });
    });
    it("an island may not share a name with a brand of the theme that builds it, where the brands are known", () => {
      const themes = [{ name: "main", theme: "./theme.ts" }, { name: "ocean", theme: "./o.ts", route: "island" as const }];
      expect(bad({ themes }, { ...acme, brands: { main: ["ocean"] } })).toMatchObject([{ code: "name.clash", path: "themes[1].name" }]);
      ok({ themes }, { ...acme, brands: { main: ["lagoon"] } });
      ok({ themes });
      ok({ themes: [themes[0]!, { ...themes[1]!, route: "mode" as const }] }, { ...acme, brands: { main: ["ocean"] } });
    });
    it("two themes sharing an out are an error, however it is written", () => {
      expect(bad({ themes: [{ name: "a", theme: "./a.ts" }, { name: "b", theme: "./b.ts", out: "./refract" }] })).toMatchObject([{ code: "config.shared-output", path: "themes[1].out" }]);
      const e = bad({ themes: [{ name: "a", theme: "./a.ts", out: "./x/y" }, { name: "b", theme: "./b.ts", out: "x/./y/" }] });
      expect(e).toMatchObject([{ code: "config.shared-output", path: "themes[1].out", sources: [{ path: "themes[0].out" }] }]);
      expect(e[0]!.problem).toContain("both print into ./x/y");
    });
    it("two themes sharing an alias are an error", () => {
      expect(bad({ themes: [{ name: "a", theme: "./a.ts" }, { name: "b", theme: "./b.ts", alias: "@refract-theme" }] })).toMatchObject([{ code: "config.shared-alias", path: "themes[1].alias" }]);
      expect(bad({ link: "@a/b", themes: [{ name: "a", theme: "./a.ts" }, { name: "b", theme: "./b.ts", alias: "@a/b" }] })).toMatchObject([{ code: "config.shared-alias", path: "themes[1].alias" }]);
    });
    it("nested folders are an error, either way round; siblings are fine, and so are folders that share only a name start", () => {
      const e1 = bad({ themes: [{ name: "a", theme: "./a.ts", out: "./site" }, { name: "b", theme: "./b.ts", out: "./site/admin" }] });
      expect(e1).toMatchObject([{ code: "config.shared-output", path: "themes[1].out" }]);
      expect(e1[0]!.problem).toContain("is inside");
      expect(bad({ themes: [{ name: "a", theme: "./a.ts", out: "./site/admin" }, { name: "b", theme: "./b.ts", out: "./site" }] })).toMatchObject([{ code: "config.shared-output" }]);
      expect(bad({ out: ".", themes: [{ name: "a", theme: "./a.ts" }, { name: "b", theme: "./b.ts" }] }).map((m) => m.code)).toEqual(expect.arrayContaining(["config.shared-output", "config.out-project-root"]));
      ok({ themes: [{ name: "a", theme: "./a.ts", out: "./site" }, { name: "b", theme: "./b.ts", out: "./site-admin" }, { name: "c", theme: "./c.ts", out: "./other/site" }] });
    });
    it("a theme with no folder is in no overlap", () => {
      ok({ themes: [{ name: "a", theme: "./a.ts" }, { name: "n", theme: "./n.ts" }], adapters: [{ use: "css" }, { use: "json", theme: "n" }] });
    });
  });
});

describe("95b. short forms and per-instance rows", () => {
  it("adapters: [names] are instances with their defaults, named by the adapter's short name", () => {
    const c = ok({ adapters: ["css", "styled-components", "json"] });
    expect(c.adapters.map((a) => [a.use, a.name, a.themes, a.minify, a.out])).toEqual([["css", "css", ["theme"], false, undefined], ["styled-components", "styled", ["theme"], false, undefined], ["json", "json", ["theme"], false, undefined]]);
    expect(ok({ adapters: [{ use: "css" }, { use: "styled-components" }, { use: "json" }] }).adapters).toEqual(c.adapters);
  });
  it("an instance is named by `name` when one adapter is used twice; an adapter that is a package goes by its own name", () => {
    const c = ok({ adapters: ["css", { use: "css", name: "css-dark", values: { baked: { theme: "dark" } } }, "@acme/adapter-x"] });
    expect(c.adapters.map((a) => a.name)).toEqual(["css", "css-dark", "@acme/adapter-x"]);
    expect(c.adapters[1]!.options).toEqual({ values: { baked: { theme: "dark" } } });
  });
  it("themes: [paths] are entries named from their files", () => {
    const c = ok({ themes: ["./theme.ts", "./admin.ts", "./apps/kit.json"] });
    expect(c.themes.map((t) => [t.name, t.theme, t.kind])).toEqual([["theme", "./theme.ts", "unscoped"], ["admin", "./admin.ts", "unscoped"], ["kit", "./apps/kit.json", "unscoped"]]);
    expect(ok({ themes: ["./theme.ts", { theme: "./admin.ts" }] }).themes.map((t) => t.name)).toEqual(["theme", "admin"]);
    expect(ok({ themes: [{ name: "web", theme: "./theme.ts" }] }).themes[0]!.name).toBe("web");
  });
  it("an instance with no theme builds every unscoped theme that has a folder; one that names a theme builds that one", () => {
    const c = ok({ themes: [{ name: "isl", theme: "./i.ts", route: "island" }, { name: "web", theme: "./w.ts" }, { name: "admin", theme: "./a.ts" }, { name: "native", theme: "./n.ts" }], adapters: ["css", { use: "json", theme: "native" }] });
    expect(c.adapters.map((a) => a.themes)).toEqual([["web", "admin"], ["native"]]);
    expect(c.adapters[0]).not.toHaveProperty("theme");
    expect(c.adapters[1]!.theme).toBe("native");
    // `native` is named by one instance and no other reaches it: no folder; `admin` is reached by the instance with no theme: a folder
    expect(c.themes.map((t) => [t.name, t.out])).toEqual([["isl", undefined], ["web", "./refract"], ["admin", "./refract-admin"], ["native", undefined]]);
  });
  it("F1: an instance with no theme reaches the themes that have a folder; a theme only instances name has none, and is built by those that name it", () => {
    const c = ok({ themes: ["./theme.ts", "./admin.ts", "./kit.ts"], adapters: ["css", { use: "json", name: "j2", theme: "admin" }] });
    expect(c.themes.map((t) => [t.name, t.out])).toEqual([["theme", "./refract"], ["admin", undefined], ["kit", "./refract-kit"]]);
    expect(c.adapters.map((a) => a.themes)).toEqual([["theme", "kit"], ["admin"]]);
    // with a folder of its own the entry is reached by both
    const d = ok({ themes: ["./theme.ts", { theme: "./admin.ts", out: "./a" }], adapters: ["css", { use: "json", name: "j2", theme: "admin" }] });
    expect(d.adapters.map((a) => a.themes)).toEqual([["theme", "admin"], ["admin"]]);
  });
  it("per-instance out, minify and banner are resolved; every other option is passed through", () => {
    const c = ok({
      adapters: [
        { use: "css", out: "./public/", minify: true, banner: "/* Acme web theme */", files: "components", forcedColors: true, readable: true, sourceMap: true, shadow: "inherit", prefix: "x", skip: ["has"] },
        { use: "json", out: "docs" },
      ],
    });
    expect(c.adapters[0]).toEqual({ use: "css", name: "css", first: true, subpath: "public", themes: ["theme"], out: "./public", minify: true, banner: "/* Acme web theme */", tokens: "used", options: { files: "components", forcedColors: true, readable: true, sourceMap: true, shadow: "inherit", prefix: "x", skip: ["has"] } });
    expect(c.adapters[1]).toMatchObject({ out: "./docs", minify: false });
    expect(c.adapters[1]).not.toHaveProperty("banner");
  });
  it("an instance out that leaves the theme's folder is an error (the config check)", () => {
    expect(bad({ adapters: [{ use: "css", out: "../elsewhere" }] })).toMatchObject([{ code: "shape.pattern" }]);
  });
  describe("only (build --only)", () => {
    const w: RefractConfig = { themes: [{ name: "web", theme: "./w.ts" }, { name: "native", theme: "./n.ts" }], adapters: ["css", "json", { use: "json", name: "json-native", theme: "native" }] };
    it("names an instance or a theme", () => {
      expect(ok(w, { ...acme, only: ["css", "json-native"] }).only).toEqual({ themes: [], instances: ["css", "json-native"] });
      expect(ok(w, { ...acme, only: ["native"] }).only).toEqual({ themes: ["native"], instances: [] });
      expect(ok(w, { ...acme, only: ["css", "css"] }).only).toEqual({ themes: [], instances: ["css"] });
      expect(ok(w).only).toBeUndefined();
      expect(ok(w, { ...acme, only: [] }).only).toBeUndefined();
    });
    it("F5: a name that is a theme and an instance is both; a scoped child is rejected, naming the theme that builds it", () => {
      const both: RefractConfig = { themes: [{ name: "web", theme: "./w.ts" }, { name: "json", theme: "./j.ts", out: "./j" }, { name: "blue", theme: "./b.ts", route: "island" }], adapters: ["css", "json"] };
      expect(ok(both, { ...acme, only: ["json"] }).only).toEqual({ themes: ["json"], instances: ["json"] });
      const e = bad(both, { ...acme, only: ["blue"] });
      expect(e).toMatchObject([{ code: "config.unknown-only", path: "only" }]);
      expect(e[0]!.problem).toContain("island");
      expect(e[0]!.fix).toContain("--only web");
    });
    it("a name that is neither is an error with the nearest and the list", () => {
      const e = bad(w, { ...acme, only: ["jsn"] });
      expect(e).toMatchObject([{ code: "config.unknown-only", path: "only" }]);
      expect(e[0]!.fix).toContain('did you mean "json"');
      expect(e[0]!.fix).toContain("css, json, json-native, web, native");
      expect(codes(bad(w, { ...acme, only: ["zzz", "yyy"] }))).toEqual(["config.unknown-only", "config.unknown-only"]);
    });
  });
});

describe("the new codes are registered", () => {
  it("every code resolveConfig emits is in the registry", () => {
    for (const c of ["build.not-yet", "config.prefix-fallback", "config.prefix-needed", "config.theme-name-needed", "config.scoped-output", "config.shared-output", "config.alias-with-link", "config.unknown-only", "config.legacy-option"]) expect(CODES).toHaveProperty([c]);
  });
});


// ---- 95c: 0.1's options. The lists are 0.1's source (build/config.ts ThemeConfig and EmitTarget, the CSS, SCSS, styled-components and JSON adapters' option types, build/cli.ts).
const V01 = {
  file: ["theme.config.ts", "theme.config.mjs", "theme.config.js"],
  config: ["raw", "parent", "scope", "targets", "media", "units", "baseFontSize", "shadesFollowModes", "types"],
  target: ["adapter", "outDir", "helpers", "name", "emit", "guide", "preview", "banner", "content", "keep", "trimComponents"],
  adapter: ["prefix", "classPrefix", "inline", "colorFormat", "naming", "layer", "reducedMotion", "forcedColors", "shareVariantBase", "minify", "colorScheme", "modePrefix", "indent", "language", "scheme", "refs"],
  cli: ["--config", "--target", "--out", "--content"],
} as const;
const BUILT_INS = ["css", "scss", "styled-components", "json"] as const;
const clean = (w: RefractConfig): void => {
  expect(checkConfig(w).filter((m) => m.level !== "note")).toEqual([]); // a package adapter's options are noted as not checked
  expect(resolveConfig(w, acme).messages.filter((m) => m.level === "error")).toEqual([]);
};
const NOT_THE_RECORDS = /\bM\d|\bQ\d|ADR|\bS\d+\b|\bT\d+\b|plan/;

describe("95c. every 0.1 option is kept, or an error that names its replacement", () => {
  it("the table matches the recorded 0.1 list, each option once", () => {
    for (const place of Object.keys(V01) as (keyof typeof V01)[]) expect(LEGACY_OPTIONS.filter((x) => x.place === place).map((x) => x.name).sort(), place).toEqual([...V01[place]].sort());
    expect(new Set(LEGACY_OPTIONS.map((x) => `${x.place}:${x.name}`)).size).toBe(LEGACY_OPTIONS.length);
  });
  it("what R-IN-8 says is kept is kept, and what it says is dropped or renamed is not", () => {
    for (const [p, n] of [["target", "banner"], ["target", "name"], ["adapter", "minify"], ["adapter", "forcedColors"], ["adapter", "prefix"]] as const) expect(legacyOption(p, n)?.status, n).toBe("kept");
    expect(legacyOption("target", "outDir")).toMatchObject({ status: "moved", now: expect.stringContaining("out") });
    expect(legacyOption("target", "emit")?.now).toContain('files: "components"');
    expect(legacyOption("cli", "--target")?.now).toContain("--only");
    for (const n of ["preview", "helpers", "trimComponents"] as const) expect(legacyOption("target", n)?.status, n).toBe("dropped");
    for (const n of ["naming", "classPrefix", "shareVariantBase", "layer"] as const) expect(legacyOption("adapter", n)?.status, n).toBe("dropped");
    expect(legacyOption("adapter", "reducedMotion")?.now).toContain("globals.reducedMotion");
    expect(legacyOption("config", "media")?.now).toContain("queryUnit");
    expect(legacyOption("adapter", "inline")?.now).toContain('values: "baked"');
  });
  it("every replacement is written for the user: no record, plan or ADR number", () => {
    for (const x of LEGACY_OPTIONS) {
      expect(x.now, x.name).not.toMatch(NOT_THE_RECORDS);
      const m = legacyMessage(x.place, x.name);
      if (m) expect(m.problem + m.fix, x.name).not.toMatch(NOT_THE_RECORDS);
    }
  });

  describe("a key of 0.1's config, at the top level", () => {
    // `raw` is a key of this config again (step 289: whether raw.js is written), so it is a type error, not a legacy one
    it("raw: true and false are keys; an object (0.1's raw) is a type error", () => {
      clean({ raw: true });
      clean({ raw: false });
      expect(checkConfig({ raw: {} } as unknown as RefractConfig)).toMatchObject([{ path: "raw", code: "config.legacy-option", level: "error" }]);
      expect(checkConfig({ raw: { colors: {} } } as unknown as RefractConfig)[0]!.fix).toContain("themes");
    });
    for (const x of LEGACY_OPTIONS.filter((y) => y.place === "config" && y.name !== "raw")) {
      it(x.name, () => {
        for (const m of [checkConfig({ [x.name]: x.name === "media" ? { unit: "rem" } : {} } as RefractConfig), resolveConfig({ [x.name]: 1 } as RefractConfig, acme).messages]) {
          expect(m).toHaveLength(1);
          expect(m[0]).toMatchObject({ code: "config.legacy-option", level: "error", path: x.name });
          expect(m[0]!.problem).toContain(x.name);
          expect(m[0]!.fix).toContain(x.now);
        }
        expect(resolveConfig({ [x.name]: 1 } as RefractConfig, acme).config).toBeUndefined();
      });
    }
  });

  describe("a target option of 0.1, on an adapter instance (any adapter, a package's too)", () => {
    for (const x of LEGACY_OPTIONS.filter((y) => y.place === "target")) {
      it(x.name, () => {
        if (x.status === "kept") {
          for (const use of [...BUILT_INS, "@acme/adapter-x"]) clean({ adapters: [{ use, [x.name]: x.name === "banner" ? "/* a */" : "extra-name" }] });
          return;
        }
        // on a package adapter only the two keys that were the target's own are 0.1's; any other key is the package's
        const everywhere = x.name === "adapter" || x.name === "outDir";
        if (!everywhere) clean({ adapters: [{ use: "@acme/adapter-x", [x.name]: "x" }] });
        for (const use of everywhere ? [...BUILT_INS, "@acme/adapter-x"] : BUILT_INS) {
          const m = checkConfig({ adapters: [{ use, [x.name]: x.name === "adapter" ? "css" : ["a"] }] } as RefractConfig);
          expect(m, `${use}`).toHaveLength(1);
          expect(m[0], use).toMatchObject({ code: "config.legacy-option", level: "error", path: `adapters[0].${x.name}` });
          expect(m[0]!.fix).toContain(x.now);
        }
        expect(resolveConfig({ adapters: [{ use: "css", [x.name]: "x" }] } as RefractConfig, acme).config).toBeUndefined();
      });
    }
    it("0.1's `adapter` key names `use`, and its outDir `out`", () => {
      const m = checkConfig({ adapters: [{ adapter: "css", outDir: "./out" }] } as unknown as RefractConfig);
      expect(m.find((x) => x.path === "adapters[0].outDir")).toMatchObject({ code: "config.legacy-option" });
      expect(m.find((x) => x.path === "adapters[0].outDir")!.fix).toContain("out");
      expect(m.find((x) => x.path === "adapters[0].adapter")!.fix).toContain("use");
    });
  });

  describe("an adapter option of 0.1, on the built-in adapters", () => {
    // the options each built-in adapter takes now: those are not errors there
    const takes = (use: string, k: string): boolean => (use === "css" ? ["prefix", "forcedColors", "minify"] : use === "scss" || use === "styled-components" ? ["forcedColors", "minify"] : ["minify"]).includes(k);
    for (const x of LEGACY_OPTIONS.filter((y) => y.place === "adapter")) {
      it(x.name, () => {
        for (const use of BUILT_INS) {
          const w = { adapters: [{ use, [x.name]: x.name === "minify" || x.name === "forcedColors" ? true : "x" }] } as RefractConfig;
          if (takes(use, x.name)) {
            clean(w);
            continue;
          }
          const m = checkConfig(w);
          if (x.status === "kept") {
            // kept in 0.1 and still the adapter's own, or not an option of this adapter at all: an ordinary option error
            expect(m, `${use} ${x.name}`).toMatchObject([{ code: "config.adapter-option", path: `adapters[0].${x.name}` }]);
          } else {
            expect(m, `${use} ${x.name}`).toHaveLength(1);
            expect(m[0], `${use} ${x.name}`).toMatchObject({ code: "config.legacy-option", level: "error", path: `adapters[0].${x.name}` });
            expect(m[0]!.fix).toContain(x.now);
          }
        }
      });
    }
    it("a package adapter's own options are its own, even when 0.1 had one of the same name", () => {
      clean({ adapters: [{ use: "@acme/adapter-x", inline: true, language: "ts", indent: 4 }] });
      expect(checkConfig({ adapters: [{ use: "@acme/adapter-x", inline: true }] } as RefractConfig).map((m) => m.code)).toEqual(["config.adapter-unchecked"]);
    });
    it("what is kept works where the replacement says", () => {
      clean({ prefix: "ds", adapters: [{ use: "css", prefix: "x", forcedColors: true, minify: true, name: "css", banner: "/* a */" }, { use: "scss", forcedColors: true, minify: true }, { use: "styled-components", forcedColors: true, minify: true }] });
    });
  });

  describe("a flag of 0.1's build", () => {
    for (const x of LEGACY_OPTIONS.filter((y) => y.place === "cli")) {
      it(x.name, () => {
        const m = legacyMessage("cli", x.name);
        if (x.status === "kept") return expect(m).toBeUndefined();
        expect(m).toMatchObject({ code: "config.legacy-option", level: "error" });
        expect(m!.problem).toContain(x.name);
        expect(m!.fix).toContain(x.now);
      });
    }
    it("a flag 0.2 does not know from 0.1 is not an option of this table", () => {
      expect(legacyMessage("cli", "--nope")).toBeUndefined();
      expect(legacyMessage("config", "constructor")).toBeUndefined();
      expect(legacyOption("config", "__proto__")).toBeUndefined();
    });
  });

  describe("0.1's config file", () => {
    const dirs: string[] = [];
    afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
    for (const f of V01.file) {
      it(`${f} alone is an error naming refract.config.ts`, async () => {
        const dir = mkdtempSync(join(tmpdir(), "refract-legacy-"));
        dirs.push(dir);
        writeFileSync(join(dir, f), "export default {};\n");
        const r = await loadConfig(dir);
        expect(r.config).toBeUndefined();
        expect(r.messages).toMatchObject([{ code: "config.legacy-option", level: "error", file: join(dir, f) }]);
        expect(r.messages[0]!.fix).toContain("refract.config.ts");
        expect(r.messages[0]!.problem).toContain(f);
      });
    }
    it("beside a refract.config the old file is left alone", async () => {
      const dir = mkdtempSync(join(tmpdir(), "refract-legacy-"));
      dirs.push(dir);
      writeFileSync(join(dir, "theme.config.ts"), "export default {};\n");
      writeFileSync(join(dir, "refract.config.json"), "{}\n");
      const r = await loadConfig(dir);
      expect(r.messages).toEqual([]);
      expect(r.config).toEqual({});
    });
  });
});

// ---- step 95b: the review's fixes
describe("95b review fixes", () => {
  it("F2: under link or package the default out is theme/out, with the package at <out>/manifest; a written out is kept", () => {
    for (const w of [{ link: true }, { link: "@acme/theme" }, { package: "@acme/theme" }] as RefractConfig[]) {
      const c = ok(w);
      expect(c.themes[0], JSON.stringify(w)).toMatchObject({ out: "./theme/out", packageDir: "./theme/out/manifest" });
    }
    expect(ok({ package: "@acme/theme", out: "./dist/t" }).themes[0]).toMatchObject({ out: "./dist/t", packageDir: "./dist/t/manifest" });
    expect(ok({ themes: [{ theme: "./a.ts", package: "@acme/a" }] }).themes[0]).toMatchObject({ out: "./theme/out", packageDir: "./theme/out/manifest" });
    expect(ok({}).themes[0]).toMatchObject({ out: "./refract" });
    expect(ok({}).themes[0]).not.toHaveProperty("packageDir");
    // a further theme with a package: its own folder, the package under it
    expect(ok({ themes: ["./a.ts", { name: "kit", theme: "./k.ts", package: "@acme/kit" }] }).themes[1]).toMatchObject({ out: "./refract-kit", packageDir: "./refract-kit/manifest" });
  });
  it("F3: the alias is never taken from package; package names and aliases are one list with no repeats", () => {
    const c = ok({ themes: ["./a.ts", { name: "kit", theme: "./k.ts", package: "@acme/kit" }] });
    expect(c.themes[1]!.alias).toBe("@refract-kit");
    expect(bad({ themes: [{ name: "a", theme: "./a.ts", package: "@acme/x" }, { name: "b", theme: "./b.ts", package: "@acme/x" }] })).toMatchObject([{ code: "config.shared-alias", path: "themes[1].package" }]);
    expect(bad({ themes: [{ name: "a", theme: "./a.ts" }, { name: "b", theme: "./b.ts", package: "@refract-theme" }] })).toMatchObject([{ code: "config.shared-alias", path: "themes[1].package" }]);
  });
  it("F4: on a package adapter only adapter and outDir are 0.1's errors", () => {
    clean({ adapters: [{ use: "@acme/x-y", content: ["a"], keep: ["b"], emit: "single", guide: true, helpers: ["c"] }] });
    expect(checkConfig({ adapters: [{ use: "@acme/x-y", outDir: "./o" }] } as RefractConfig).map((m) => m.code)).toContain("config.legacy-option");
  });
  it("F6: a profile prefix is checked like prefix", () => {
    expect(bad({}, { ...acme, profilePrefix: "3d" })).toMatchObject([{ code: "config.prefix-needed", path: "prefix" }]);
    expect(ok({}, { ...acme, profilePrefix: "" }).prefix).toBe("");
    expect(ok({ prefix: "x" }, { ...acme, profilePrefix: "3d" }).prefix).toBe("x");
  });
  it("F7: an instance naming a scoped child is an error that names the theme that builds it", () => {
    const e = bad({ themes: [{ name: "web", theme: "./w.ts" }, { name: "blue", theme: "./b.ts", route: "island" }], adapters: [{ use: "json", theme: "blue" }] });
    expect(e).toMatchObject([{ code: "config.scoped-output", path: "adapters[0].theme" }]);
    expect(e[0]!.fix).toContain("web");
  });
  it("F8: the texts", () => {
    const fix = (w: unknown, path: string): string => checkConfig(w as RefractConfig).find((m) => m.path === path)!.fix!;
    expect(fix({ adapters: [{ use: "scss", indent: 2 }] }, "adapters[0].indent")).toContain("Sass and the JSON");
    expect(fix({ adapters: [{ use: "json", indent: 2 }] }, "adapters[0].indent")).toContain("Sass and the JSON");
    expect(fix({ adapters: [{ use: "scss", prefix: "x" }] }, "adapters[0].prefix")).toContain("top-level prefix");
    expect(fix({ adapters: [{ use: "styled-components", prefix: "x" }] }, "adapters[0].prefix")).toContain("top-level prefix");
    ok({ adapters: [{ use: "css", prefix: "x" }] });
    for (const banner of [true, { name: "a", version: "1" }]) expect(fix({ adapters: [{ use: "css", banner }] }, "adapters[0].banner")).toContain("banner text as a string");
    expect(fix({ adapters: [{ use: "styled-components", language: "js" }] }, "adapters[0].language")).toBe("JS is the default: remove language");
    expect(fix({ adapters: [{ use: "styled-components", language: "ts" }] }, "adapters[0].language")).toContain("js: false");
    const content = checkConfig({ adapters: [{ use: "css", content: ["a"] }] } as RefractConfig);
    expect(content).toHaveLength(1);
    expect(content[0]!.fix).toContain("not supported yet");
  });
  it("F9: folders and aliases compare case-folded; two instances of one adapter writing one folder are an error", () => {
    expect(bad({ themes: [{ name: "a", theme: "./a.ts", out: "./Site" }, { name: "b", theme: "./b.ts", out: "./site" }] })).toMatchObject([{ code: "config.shared-output" }]);
    expect(bad({ themes: [{ name: "a", theme: "./a.ts", out: "./Site" }, { name: "b", theme: "./b.ts", out: "./site/x" }] })).toMatchObject([{ code: "config.shared-output" }]);
    expect(bad({ themes: [{ name: "a", theme: "./a.ts", alias: "@Site" }, { name: "b", theme: "./b.ts", alias: "@site" }] })).toMatchObject([{ code: "config.shared-alias" }]);
    const e = bad({ adapters: [{ use: "css", out: "./pub" }, { use: "css", name: "css2", out: "./PUB" }] });
    expect(e).toMatchObject([{ code: "config.shared-output", path: "adapters[1].out", sources: [{ path: "adapters[0].out" }] }]);
    ok({ adapters: [{ use: "css", out: "./pub" }, { use: "json", out: "./pub" }, { use: "css", name: "css2", out: "./other" }] });
    ok({ themes: ["./a.ts", { name: "b", theme: "./b.ts", out: "./b" }], adapters: [{ use: "css", out: "./pub", theme: "a" }, { use: "css", name: "css2", out: "./pub", theme: "b" }] });
  });
  it("Q608 and ease: the unusable package name gives the line to write; the result says where the prefix came from", () => {
    expect(bad({}, { packageJson: { name: "3d-kit" } })[0]!.fix).toContain('prefix: "d"');
    expect(bad({}, { packageJson: { name: "my.org-x" } })[0]!.fix).toContain('prefix: "myorg"');
    expect(bad({}, { packageJson: { name: "@/x" } })[0]!.fix).toContain('prefix: "app"');
    expect(ok({}, { packageJson: { name: "my-app" } })).toMatchObject({ prefix: "my", prefixFrom: "package" });
  });
});

// ---- the build-config examples (read-only corpus in the notes repo), resolved for real
describe("the examples (build-config, child-themes, brands)", () => {
  const candidates = [process.env["REFRACT_EXAMPLES_DIR"], fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url)), fileURLToPath(new URL("../../../../scratch/subsystem-examples", import.meta.url))];
  const corpus = candidates.find((c) => c !== undefined && existsSync(join(c, "build-config")));
  const load = async (rel: string): Promise<Record<string, any>> => (await import(/* @vite-ignore */ pathToFileURL(join(corpus!, rel)).href)) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const source = (rel: string): string => readFileSync(join(corpus!, rel), "utf8");
  const required = Boolean(process.env["CI"] ?? process.env["REFRACT_EXAMPLES_DIR"]);
  if (!corpus && required) it("the examples corpus is found", () => expect.fail("the examples corpus is missing: set REFRACT_EXAMPLES_DIR"));
  const suite = corpus ? describe : describe.skip;
  const says = (rel: string, text: string) => expect(source(rel).includes(text), `${rel} says ${text}`).toBe(true);
  const B = "build-config/";
  const opts = (m: Record<string, any>, extra: ResolveOptions = {}): ResolveOptions => ({ packageJson: m["packageJson"], ...extra }); // eslint-disable-line @typescript-eslint/no-explicit-any
  const resolveEx = async (rel: string, name = "config", extra: ResolveOptions = {}) => {
    const m = await load(rel);
    return ok(structuredClone(m[name]) as RefractConfig, opts(m, extra));
  };

  suite("every exported config resolves, and says what its comments say", () => {
    it("the comments say what the tests below assert", () => {
      says(B + "01-no-config.ts", `prefix "acme" (from the package name), strategy "composed", root ":root", out "refract", alias "@refract-theme"`);
      says(B + "01-no-config.ts", "a scoped name gives its scope and any other name gives the part up to its first `-`");
      says(B + "01-no-config.ts", "`rf` is the prefix when there is no package.json");
      says(B + "02-prefix-and-an-adapter-option.ts", "The config's value wins over the package name");
      says(B + "05-utilities-and-content.ts", "`content` is a config key");
      says(B + "06-several-unscoped-themes.ts", "The first unscoped entry takes the top-level `out` and `alias`");
      says(B + "06-several-unscoped-themes.ts", "`./refract-admin/` and `@refract-admin`");
      says(B + "06-several-unscoped-themes.ts", "`kit` sets a `package`");
      says(B + "07-scoped-themes.ts", "`route: \"island\"` prints its own file into the output of the theme that builds it");
      says(B + "07-scoped-themes.ts", "`kit` sets no `brands`, so its brands print as the default, a mode");
      says(B + "09-output-destinations.ts", "`refract build --only <theme|instance>` builds one theme or one adapter instance, by its name");
      says(B + "11-a-published-system.ts", "`link` and `package` exclude each other");
      says(B + "13-accessibility-and-output.ts", "the config's `prefix` wins; with none, the theme's own profile prefix");
      says(B + "14-beast-mode.ts", "`native` is named only by an adapter instance below, so it needs no folder");
      says(B + "14-beast-mode.ts", "and the entry's wins");
    });

    it("01: the prefix names resolve as the comment computes them; the empty config is the defaults", async () => {
      const m = await load(B + "01-no-config.ts");
      expect(m["names"].map((n: string) => ok({}, { packageJson: { name: n } }).prefix)).toEqual(["acme", "acme", "acme", "acme"]);
      const c = await resolveEx(B + "01-no-config.ts");
      expect(c).toMatchObject({ prefix: "acme", strategy: "composed", root: ":root", out: "./refract", alias: "@refract-theme", strictTokens: true });
      expect(c.themes).toHaveLength(1);
      expect(c.adapters.map((a) => a.use)).toEqual(["css"]);
      expect(c).not.toHaveProperty("link");
      expect(c).not.toHaveProperty("package");
      expect(ok(undefined, { packageJson: m["packageJson"] })).toEqual(c);
    });
    it("02: the config's prefix wins; out and alias go to the first theme; the css instance keeps its option", async () => {
      const c = await resolveEx(B + "02-prefix-and-an-adapter-option.ts");
      expect(c.prefix).toBe("ds");
      expect(c.prefixFrom).toBe("config");
      expect(c.themes[0]).toMatchObject({ out: "./styles/theme", alias: "@theme" });
      expect(c.adapters[0]!.options).toEqual({ forcedColors: true });
    });
    it("03: the short form and the long form resolve to the same instances, named css, styled and json", async () => {
      const a = await resolveEx(B + "03-switching-and-adding-adapters.ts");
      const b = await resolveEx(B + "03-switching-and-adding-adapters.ts", "longForm");
      expect(a.adapters).toEqual(b.adapters);
      expect(a.adapters.map((x) => x.name)).toEqual(["css", "styled", "json"]);
    });
    it("04: composed with files; atomic with a budget", async () => {
      const c = await resolveEx(B + "04-strategy-and-files.ts");
      expect(c).toMatchObject({ strategy: "composed", prefix: "acme", budget: { css: "120kB" } });
      expect(c.adapters[0]!.options).toEqual({ files: "components" });
      expect(await resolveEx(B + "04-strategy-and-files.ts", "atomic")).toMatchObject({ strategy: "atomic", budget: { classAtoms: 30 } });
    });
    it("05: content is accepted and scanned: no warning", async () => {
      const m = await load(B + "05-utilities-and-content.ts");
      const r = resolveConfig(structuredClone(m["config"]), opts(m));
      expect(r.messages).toEqual([]);
      expect(r.config!.content).toEqual(["./src/**/*.{ts,tsx,html}", "./index.html"]);
    });
    it("06: main, admin, kit and docs get the folders, aliases and package the comments give", async () => {
      const c = await resolveEx(B + "06-several-unscoped-themes.ts");
      expect(c.themes.map((t) => [t.name, t.out, t.alias, t.package, t.additions])).toEqual([
        ["main", "./refract", "@refract-theme", undefined, "note"],
        ["admin", "./refract-admin", "@refract-admin", undefined, "error"],
        ["kit", "./refract-kit", "@refract-kit", "@acme/kit", "note"],
        ["docs", "./site-theme", "@site/theme", undefined, "note"],
      ]);
      const s = await resolveEx(B + "06-several-unscoped-themes.ts", "short");
      expect(s.themes.map((t) => [t.name, t.out, t.alias])).toEqual([["theme", "./refract", "@refract-theme"], ["admin", "./refract-admin", "@refract-admin"]]);
    });
    it("07: blue is an island and partner a mode child with a selector, both built by main; brands per entry", async () => {
      const c = await resolveEx(B + "07-scoped-themes.ts");
      const by = Object.fromEntries(c.themes.map((t) => [t.name, t]));
      expect(by["blue"]).toMatchObject({ kind: "island", builtBy: "main" });
      expect(by["partner"]).toMatchObject({ kind: "mode", selector: ".partner", builtBy: "main" });
      expect(by["blue"]).not.toHaveProperty("out");
      expect([by["main"].brands, by["admin"].brands, by["kit"].brands]).toEqual(["island", "island", "mode"]);
      // an island may not share a name with a brand: `ocean` is main's brand, `blue` is not
      const m = await load(B + "07-scoped-themes.ts");
      const w = structuredClone(m["config"]);
      expect(resolveConfig(w, opts(m, { brands: { main: ["ocean"] } })).messages.filter((x) => x.level === "error")).toEqual([]);
      w.themes.find((t: any) => t.name === "blue").name = "ocean"; // eslint-disable-line @typescript-eslint/no-explicit-any
      expect(bad(w, opts(m, { brands: { main: Object.keys(m["default"]["brands"]) } }))).toMatchObject([{ code: "name.clash" }]);
    });
    it("08: each app's config gives its theme the default folder and the prefix the comment says", async () => {
      const m = await load(B + "08-a-monorepo.ts");
      for (const [app, a] of Object.entries(m["apps"] as Record<string, any>)) { // eslint-disable-line @typescript-eslint/no-explicit-any
        const c = ok(structuredClone(a.config), { packageJson: a.packageJson });
        expect(c, app).toMatchObject({ prefix: "acme", out: "./refract", alias: "@refract-theme" });
        expect(c.themes[0], app).toMatchObject({ out: "./refract", alias: "@refract-theme" });
      }
      expect(prefixFromPackageName(m["uiPackage"].packageJson.name)).toBe("acme");
      expect(Object.keys(m["apps"])).toEqual(["apps/web", "apps/admin"]);
      expect(m["apps"]["apps/web"].config.themes[0].theme).toBe("../../packages/ui/theme.ts");
    });
    it("09: the out, minify and banner of each instance; --only names the instances", async () => {
      const c = await resolveEx(B + "09-output-destinations.ts", "config", { only: ["css", "json"] });
      expect(c.adapters[0]).toMatchObject({ name: "css", out: "./public", minify: true, banner: "/* Acme web theme */" });
      expect(c.adapters[1]).toMatchObject({ name: "json", out: "./docs", minify: false });
      expect(c.only).toEqual({ themes: [], instances: ["css", "json"] });
      const m = await load(B + "09-output-destinations.ts");
      expect(bad(m["config"], opts(m, { only: ["target"] }))).toMatchObject([{ code: "config.unknown-only" }]);
    });
    it("10: the include files are kept, with no warning", async () => {
      const m = await load(B + "10-figma-first.ts");
      const r = resolveConfig(structuredClone(m["config"]), opts(m, { profilePrefix: "fig" }));
      expect(r.messages).toEqual([]);
      expect(r.config).toMatchObject({ prefix: "fig", prefixFrom: "profile" });
      expect(r.config!.themes[0]).toMatchObject({ name: "main", theme: "./foundations.figma.json", include: ["./buttons.figma.json", "./forms.figma.json"] });
    });
    it("11: link, a named link and a package", async () => {
      expect(await resolveEx(B + "11-a-published-system.ts")).toMatchObject({ link: LINK_NAME });
      const named = await resolveEx(B + "11-a-published-system.ts", "named");
      expect(named.link).toBe("@acme/theme");
      expect(named.themes[0]).toMatchObject({ linked: true, alias: "@acme/theme" });
      expect(await resolveEx(B + "11-a-published-system.ts", "published")).toMatchObject({ package: "@acme/theme" });
      const m = await load(B + "11-a-published-system.ts");
      expect(bad({ ...m["config"], ...m["published"] }, opts(m))).toMatchObject([{ code: "config.link-package" }]);
    });
    it("12: strictTokens, sourceMap and readable pass through; the budget is kept", async () => {
      const c = await resolveEx(B + "12-tooling.ts");
      expect(c).toMatchObject({ strictTokens: true, prefix: "acme", budget: { css: "120kB", strict: true } });
      expect(c.adapters[0]!.options).toEqual({ sourceMap: true, readable: true });
      expect(resolveConfig({ ...structuredClone((await load(B + "12-tooling.ts"))["config"]), strictTokens: false }, acme).config!.strictTokens).toBe(false);
    });
    it("13: the empty config takes the package's prefix, and prefix \"\" is unprefixed", async () => {
      expect(await resolveEx(B + "13-accessibility-and-output.ts")).toMatchObject({ prefix: "acme", prefixFrom: "package" });
      expect(await resolveEx(B + "13-accessibility-and-output.ts", "unprefixed")).toMatchObject({ prefix: "", prefixFrom: "config" });
    });
    it("14: the beast config: eight instances, native with no folder, admin a package, docs its own folder, the entry's messages win", async () => {
      const m = await load(B + "14-beast-mode.ts");
      const r = resolveConfig(structuredClone(m["config"]), opts(m));
      expect(r.messages).toEqual([]);
      const c = r.config!;
      expect(c.adapters.map((a) => a.name)).toEqual(["css", "css-dark", "shadow", "scss", "styled", "json", "json-native", "dtcg"]);
      expect(c.adapters[0]).toMatchObject({ out: "./css", minify: true, banner: "/* Acme */" });
      expect(c.adapters[6]).toMatchObject({ theme: "native" });
      expect(c.adapters.filter((a) => a.themes.includes("main"))).toHaveLength(7);
      expect(c.adapters[0]!.themes).toEqual(["main", "admin", "docs"]);
      expect(c.adapters[6]!.themes).toEqual(["native"]);
      const by = Object.fromEntries(c.themes.map((t) => [t.name, t]));
      expect(by["main"]).toMatchObject({ out: "./refract", alias: "@refract-theme", additions: "error", brands: "island" });
      expect(by["admin"]).toMatchObject({ out: "./refract-admin", alias: "@refract-admin", package: "@acme/admin-theme", packageDir: "./refract-admin/manifest" });
      expect(by["docs"]).toMatchObject({ out: "./site-theme", alias: "@site/theme" });
      expect(by["native"]).toMatchObject({ builtBy: "main" });
      expect(by["native"]).not.toHaveProperty("out");
      expect(by["blue"]).toMatchObject({ kind: "island", builtBy: "main" });
      expect(by["partner"]).toMatchObject({ kind: "mode", selector: ".partner" });
      expect(by["main"].messages).toEqual({ "shape.near-key": "off" });
      expect(by["docs"].messages).toEqual({ "shape.near-key": "warning" });
      expect(c).toMatchObject({ prefix: "acme", strictTokens: true, budget: { css: "150kB", strict: true } });
    });
    it("14, mutated: a folder shared with another theme, a nested one, a scoped child with an out, link with package", async () => {
      const m = await load(B + "14-beast-mode.ts");
      const mut = (f: (c: Record<string, any>) => void) => { const c = structuredClone(m["config"]); f(c); return bad(c, opts(m)); }; // eslint-disable-line @typescript-eslint/no-explicit-any
      expect(mut((c) => (c.themes[4].out = "./refract-admin"))).toMatchObject([{ code: "config.shared-output", path: "themes[4].out" }]);
      expect(mut((c) => (c.themes[4].out = "./refract/docs"))).toMatchObject([{ code: "config.shared-output" }]);
      expect(mut((c) => (c.themes[2].out = "./x"))).toMatchObject([{ code: "config.scoped-output", path: "themes[2].out" }]);
      expect(mut((c) => (c.themes[3].package = "@acme/p"))).toMatchObject([{ code: "config.scoped-output", path: "themes[3].package" }]);
      expect(mut((c) => { c.link = true; c.package = "@acme/p"; })).toMatchObject([{ code: "config.link-package" }]);
    });
    it("06, mutated: two themes with one out, one alias", async () => {
      const m = await load(B + "06-several-unscoped-themes.ts");
      const c = structuredClone(m["config"]);
      c.themes[1].out = "./refract";
      expect(bad(c, opts(m))).toMatchObject([{ code: "config.shared-output", path: "themes[1].out" }]);
      const d = structuredClone(m["config"]);
      d.themes[3].alias = "@acme/kit"; // the package name of `kit`
      expect(bad(d, opts(m))).toMatchObject([{ code: "config.shared-alias", path: "themes[3].alias" }]);
    });
    it("every themes list the child-themes and brands examples export resolves (no error)", async () => {
      let count = 0;
      for (const d of ["child-themes", "brands"])
        for (const f of readdirSync(join(corpus!, d)).filter((x) => /^\d.*\.ts$/.test(x))) {
          const m = await load(`${d}/${f}`);
          if (m["themes"] === undefined) continue;
          count++;
          const r = resolveConfig({ themes: structuredClone(m["themes"]) }, opts(m));
          expect(r.messages.filter((x) => x.level === "error"), `${d}/${f}`).toEqual([]);
        }
      expect(count).toBeGreaterThanOrEqual(5);
    });
    it("finds all 14 build-config examples", () => expect(readdirSync(join(corpus!, "build-config")).filter((f) => f.endsWith(".ts")).length).toBe(14));
  });
});
