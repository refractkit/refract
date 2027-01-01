// Writes `src/printed-min.ts` (Q846): the printed code of `derivations.js` (the colour, ladder and scale functions, and `retheme`) minified with the toolchain's minifier (terser), keyed by a short hash of the source text that is
// minified, so the printer prints the minified form of a function whose text it knows and the text as it is for any other. `pnpm build` runs this before rollup; a test checks the file is what this writes.
// The function texts are core's: they come from building probe themes with core's own build and reading `model.derivations.functions`.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { build } from "@refractkit/core/build";
import { defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";

/** The key of a text: its length and a 32-bit FNV-1a (the same function as src/printed-hash.ts). */
const hashOf = (text) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `${text.length}.${h.toString(36)}`;
};
const here = new URL("../", import.meta.url);
const { minify } = createRequire(createRequire(import.meta.url).resolve("@rollup/plugin-terser"))("terser");

/** The sources a build of a raw theme prints. */
async function functionsOf(theme) {
  let found;
  const adapter = defineAdapter({ name: "probe", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" }, print: (model, _core, ctx) => (ctx.brand === undefined && (found = model.derivations?.functions), []) });
  const r = await build({ format: 2, ...theme }, { prefix: "df", adapters: [{ use: adapter }] });
  const errors = r.messages.filter((m) => m.level === "error");
  if (errors.length > 0) throw new Error("gen-printed-min: a probe theme does not build: " + JSON.stringify(errors));
  return found ?? [];
}
const ink = { base: "oklch(40% 0.1 250)", ladder: { curve: "linear", labels: [100, 500], at: { 100: { l: 90, c: 0.5 } } } };
const table = { base: "oklch(40% 0.1 250)", ladder: { curve: "table" } };
const colours = { ink, tbl: table, soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }, { adjust: { c: 0.5 } }, { shift: 5 }] }, on: { ref: "colors.ink", modifiers: [{ contrast: ["#ffffff", "#000000"] }] } };
const probes = [
  { colors: colours, layout: { spacing: { base: 4, scale: { md: 4 } } }, typography: { fontSize: { base: 16, scale: "major-third" } } },
  { layout: { spacing: { base: 4, scale: { md: 4 } } } },
  { typography: { fontSize: { base: 16, scale: "major-third" } } },
  { typography: { fontSize: { base: 16, scale: "major-third" } }, layout: { spacing: { base: 4, scale: { md: 4 } } } },
  { layout: { spacing: { base: 4, scale: { md: 4 } } }, typography: { fontSize: { base: 16, scale: "major-third" } } },
];
const sources = new Set();
const names = new Set();
const exported = new Set(["retheme"]);
for (const p of probes) for (const f of await functionsOf(p)) (sources.add(f.source), names.add(f.name), f.exports.forEach((e) => exported.add(e)));
const WANT = ["color.normalize", "color.parse", "ladder.table", "ladder", "alpha", "adjust", "shift", "contrast", "scale.modular", "scale.multiples"];
const missing = WANT.filter((n) => !names.has(n));
if (missing.length > 0) throw new Error("gen-printed-min: the probe themes do not use " + missing.join(", "));

for (const file of ["src/retheme-source.ts", "src/retheme-apply-source.ts"]) {
  const text = readFileSync(new URL(file, here), "utf8");
  const m = /^const TEXT = String\.raw`([\s\S]*?)`;$/m.exec(text);
  if (m === null) throw new Error(`gen-printed-min: ${file} has no source text`);
  // the printed forms, cut as `formOf` in src/retheme-source.ts cuts them: for a theme with or without brands, with or without width values
  for (const brands of [false, true])
    for (const widths of [false, true])
      sources.add(m[1].replace(/^[ \t]*\/\/#(?!end)([a-z ]+)\n([\s\S]*?)^[ \t]*\/\/#end\n/gm, (_, kind, lines) => (kind.split(" ").every((k) => ({ brands, plain: !brands, widths, flat: !widths })[k]) ? lines : "")));
}

const fluid = /String\.raw`([\s\S]*?)`;$/m.exec(readFileSync(new URL("src/fluid-source.ts", here), "utf8"));
if (fluid === null) throw new Error("gen-printed-min: src/fluid-source.ts has no source text");
sources.add(fluid[1]);
exported.add("fluid");

// the top-level names a text declares and another text (or the module's export list) reads stay; a helper nothing reads is dropped
const declared = (code) => [...code.matchAll(/^(?:function|const|let|var) ([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
const min = async (code) => {
  const keep = declared(code).filter((n) => exported.has(n) || [...sources].some((o) => o !== code && new RegExp(`\\b${n}\\b`).test(o)));
  const out = await minify(code, { compress: { passes: 2, toplevel: true, top_retain: keep }, mangle: true, format: { comments: false } });
  if (out.code === undefined) throw new Error("gen-printed-min: terser gave nothing");
  return out.code;
};
const entries = [];
for (const s of [...sources].sort()) entries.push([hashOf(s), await min(s)]);
const file = `// Generated by scripts/gen-printed-min.mjs (Q846): do not edit. The code of \`derivations.js\` minified, keyed by a hash of the text it was made from: the functions core prints, \`retheme\` and \`retheme.apply\`.\nexport const PRINTED_MIN: Readonly<Record<string, string>> = ${JSON.stringify(Object.fromEntries(entries), null, 1)};\n`;
const target = new URL("src/printed-min.ts", here);
let old = "";
try { old = readFileSync(target, "utf8"); } catch { /* first run */ }
if (process.argv.includes("--check")) {
  if (old !== file) throw new Error("src/printed-min.ts is not current: run `pnpm gen:printed`");
} else if (old !== file) writeFileSync(target, file);
