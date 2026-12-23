// How test/fixtures/0.1/v1/* was produced (step 224). Run it by hand when you want the fixtures made again (the test never runs it, and never reads the 0.1 library):
//
//   node packages/refract-migrate/test/golden/generate-v1.cjs <path to the 0.1 library>/packages
//
// For each case it writes the 0.1 theme as profile version 1 files with 0.1's real writer (`toDTCG(raw, { profile: true })`), and beside them what 0.1's own reader (`importDTCGProfile`) reads back from the files:
// the test compares what the port in src/v1 reads with it, and what migrate writes from the v1 files with what it writes from the 0.1 theme. The `themes` case adds a modifier marked `as: "themes"` (the writer
// does not write one): a context file holds the properties that context changes.
const { mkdirSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

const lib = process.argv[2];
if (!lib) throw new Error("usage: node generate-v1.cjs <0.1 library>/packages");
const { toDTCG, importDTCGProfile } = require(join(lib, "refract/dist/dtcg.cjs.js"));
const KEY = "com.theme-registry.refract.profile";
const out = join(__dirname, "..", "fixtures", "0.1", "v1");
const write = (file, data) => {
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
};
const clone = (v) => JSON.parse(JSON.stringify(v));
for (const d of ["single", "modes", "rich", "themes", "unproduced", "refused"]) rmSync(join(out, d), { recursive: true, force: true });

(async () => {
  const { fixtures } = await import(join(lib, "theme-fixtures/src/index.mjs"));

  // 1. a single file: a palette, a typography scale, one recipe
  const single = {
    breakpoints: { sm: 576, md: 768, lg: 1024 },
    colors: { brand: { base: "#4c6ef5", variants: { soft: "#dbe4ff" } }, ink: "#111111", paper: "#ffffff" },
    typography: { fontFamily: { base: "Inter, sans-serif" }, fontSize: { base: 16, ratio: "major-third", precision: 2 } },
    layout: { spacing: { base: 8, variants: { sm: 4, lg: 16 } } },
    components: { recipes: { button: { root: { css: { display: "inline-flex", padding: { ref: "layout.spacing.sm" } }, variants: { wide: { css: { width: "100%" } } }, states: { hover: { css: { opacity: "0.9" } } } } } } },
  };
  const one = toDTCG(single, { profile: true });
  write(join(out, "single", "tokens.json"), one.files["base.tokens.json"]);
  write(join(out, "single", "source-0.1.json"), single);
  write(join(out, "single", "read-0.1.json"), importDTCGProfile(one.files["base.tokens.json"]).raw);

  // 2. a resolver with a dark context (as: modes): a small theme, and the library's own React/styled-components fixture theme (`rich`), which migrate does not convert whole yet (its effects and globals are listed)
  const dark = {
    modes: ["dark", "light"],
    breakpoints: { sm: 576, md: 768 },
    colors: { surface: { base: "#ffffff", modes: [{ mode: "dark", base: "#14171c" }] }, ink: { base: "#111111", modes: [{ mode: "dark", base: "#f1f3f5" }] }, brand: "#4c6ef5" },
    typography: { fontSize: { base: 16, variants: { sm: 14 }, responsive: [{ breakpoint: "md", query: "min", base: 18 }] } },
    layout: { spacing: { base: 8 } },
    components: { recipes: { card: { root: { css: { background: { ref: "colors.surface" }, color: { ref: "colors.ink" } } } } } },
  };
  const rich = clone(fixtures.reactSc.rawTheme);
  rich.modes = ["dark", "light"];
  rich.colors.neutral.modes = [{ mode: "dark", base: "#ced4da" }];
  rich.colors.primary.modes = [{ mode: "dark", base: "#74c0fc" }];
  for (const [name, theme] of [["modes", dark], ["rich", rich]]) {
    const w = toDTCG(theme, { profile: true });
    write(join(out, name, "resolver.json"), w.resolver);
    for (const [file, doc] of Object.entries(w.files)) write(join(out, name, file), doc);
    write(join(out, name, "source-0.1.json"), theme);
    const r = importDTCGProfile(w);
    write(join(out, name, "read-0.1.json"), { raw: r.raw, themes: r.themes });
  }

  // 3. a resolver with a modifier marked as: themes (contexts default, acme, globex)
  const base = {
    breakpoints: { sm: 576, md: 768 },
    colors: { brand: { base: "#4c6ef5", tones: false, variants: { soft: "#dbe4ff" } }, ink: "#111111", paper: "#ffffff" },
    typography: { fontFamily: { base: "Inter, sans-serif" } },
    layout: { spacing: { base: 8, variants: { sm: 4, lg: 16 } } },
    components: { recipes: { card: { root: { css: { padding: { ref: "layout.spacing.lg" }, background: { ref: "colors.paper" } }, variants: { flat: { css: { boxShadow: "none" } } } } } } },
  };
  const variant = (change) => {
    const r2 = clone(base);
    change(r2);
    return toDTCG(r2, { profile: true }).files["base.tokens.json"];
  };
  const baseFiles = toDTCG(base, { profile: true }).files["base.tokens.json"];
  /** The context file: the properties of `doc` that differ from the base file, without the document-level extension. */
  const only = (doc) => {
    const o = {};
    for (const sub of ["colors", "typography", "layout", "effects", "borders", "animation"]) {
      if (typeof doc[sub] !== "object") continue;
      for (const [prop, node] of Object.entries(doc[sub])) {
        if (prop.startsWith("$") || JSON.stringify(node) === JSON.stringify(baseFiles[sub] && baseFiles[sub][prop])) continue;
        (o[sub] ??= {})[prop] = node;
      }
    }
    return o;
  };
  const acme = only(variant((x) => { x.colors.brand.base = "#0b7285"; x.colors.brand.variants.soft = "#c5f6fa"; x.typography.fontFamily.base = "Georgia, serif"; }));
  const globex = only(variant((x) => { x.colors.brand.base = "#c92a2a"; x.colors.brand.variants.soft = "#ffe3e3"; x.layout.spacing.base = 10; }));
  const resolver = {
    version: "2025.10",
    sets: { base: { sources: [{ $ref: "base.tokens.json" }] } },
    modifiers: { brand: { $extensions: { [KEY]: { as: "themes" } }, default: "default", contexts: { default: [], acme: [{ $ref: "acme.tokens.json" }], globex: [{ $ref: "globex.tokens.json" }] } } },
    resolutionOrder: [{ $ref: "#/sets/base" }, { $ref: "#/modifiers/brand" }],
  };
  write(join(out, "themes", "resolver.json"), resolver);
  write(join(out, "themes", "base.tokens.json"), baseFiles);
  write(join(out, "themes", "acme.tokens.json"), acme);
  write(join(out, "themes", "globex.tokens.json"), globex);
  write(join(out, "themes", "source-0.1.json"), base);
  const t = importDTCGProfile({ resolver, files: { "base.tokens.json": baseFiles, "acme.tokens.json": acme, "globex.tokens.json": globex } });
  write(join(out, "themes", "read-0.1.json"), { raw: t.raw, themes: t.themes });

  // 4. `deep`: a resolver with a dark mode and four brand contexts, written by hand from the writer's output (acme also changes a responsive override and the type scale, which no token value says); only what 0.1's reader reads from it is made here
  const deep = (f) => JSON.parse(readFileSync(join(out, "deep", f), "utf8"));
  const resolverD = deep("resolver.json");
  const filesD = Object.fromEntries(["base", "dark", "acme", "globex", "initech"].map((n) => [`${n}.tokens.json`, deep(`${n}.tokens.json`)]));
  const d = importDTCGProfile({ resolver: resolverD, files: filesD });
  write(join(out, "deep", "read-0.1.json"), { raw: d.raw, themes: d.themes });

  // 5. what 0.1's reader said of a file: a generated token the rule does not make (a warning, the token dropped), and a derived variant whose source is `text` (its createTheme refused it, so the read threw)
  const plain = one.files["base.tokens.json"];
  const unproduced = clone(plain);
  unproduced.colors.brand["700"] = { $type: "color", $value: { colorSpace: "srgb", components: [0.1, 0.2, 0.9], hex: "#1a33e6" }, $extensions: { [KEY]: { generated: "steps" } } };
  write(join(out, "unproduced", "tokens.json"), unproduced);
  const ru = importDTCGProfile(unproduced);
  write(join(out, "unproduced", "read-0.1.json"), { raw: ru.raw, diagnostics: ru.report.diagnostics });
  const refused = clone(plain);
  refused.colors.brand.text = { $type: "color", $value: { colorSpace: "srgb", components: [1, 1, 1], hex: "#ffffff" } };
  refused.colors.brand.soft = { $type: "color", $value: { colorSpace: "srgb", components: [0.4, 0.3, 0.9], hex: "#664de6" }, $extensions: { [KEY]: { derive: { ref: "{colors.brand.text}", modifiers: [{ alpha: 50 }] } } } };
  write(join(out, "refused", "tokens.json"), refused);
  let refusal = null;
  try { importDTCGProfile(refused); } catch (e) { refusal = e.message; }
  write(join(out, "refused", "read-0.1.json"), { error: refusal });
})();
