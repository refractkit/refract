// Size gate — measures the gzipped size of each publishable package's runtime surface against a
// committed budget (`size-budget.json`). Zero deps: `node:zlib` gzip on the real rollup-emitted dist,
// so the number is reproducible by anyone. Exits non-zero when a budget is exceeded.
//
//   node scripts/size.mjs           # measure + enforce budgets
//   node scripts/size.mjs --report  # measure only (never fails)
//   node scripts/size.mjs --record  # measure, then write each entry's `measuredGzip` and a budget of measured + 15%, rounded up to 1 KB (do this when a step is accepted)
//
// An entry with `bundle` measures generated output the way an app ships it (the helper JS budget, M1.T6.S25, Q1007): rollup bundles the named exports of
// those files, `process.env.NODE_ENV` defined as "production" (what vite and webpack do), minified by terser. Its `maxGzip` is set by hand; `--record` keeps it.
//
// What is measured is what a browser loads: the rollup bundle is minified (terser) and gzipped (level 9). Each entry records the gzip size measured on the base branch
// (`measuredGzip`); the gate prints this build's delta against it, so a step's cost is visible before the budget is.
import { readFileSync, readdirSync, existsSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join, resolve } from "node:path";
import { createRequire } from "node:module";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const record = process.argv.includes("--record");
const reportOnly = process.argv.includes("--report") || record;

const budgetPath = join(root, "size-budget.json");
const budgets = existsSync(budgetPath) ? JSON.parse(readFileSync(budgetPath, "utf8")) : {};

/** Resolve a file spec (a path under the repo, optionally with one `*` in the basename) to real files. */
const resolveSpec = (spec) => {
  const abs = join(root, spec);
  if (!spec.includes("*")) return existsSync(abs) ? [abs] : [];
  const dir = dirname(abs);
  const base = abs.slice(dir.length + 1);
  const [pre, post] = base.split("*");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.startsWith(pre) && f.endsWith(post))
    .map((f) => join(dir, f));
};

/**
 * Follow relative ESM imports from an entry file, returning the whole reachable closure. This measures
 * exactly what a consumer bundles when they import the entry — and, crucially, ignores stale hashed
 * chunks left in `dist` by an earlier build (which a bare glob would wrongly sum).
 */
const collectClosure = (entryAbs) => {
  const seen = new Set();
  const stack = [entryAbs];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f) || !existsSync(f)) continue;
    seen.add(f);
    const src = readFileSync(f, "utf8");
    const dir = dirname(f);
    for (const m of src.matchAll(/(?:from|import)\s*["'](\.\.?\/[^"']+)["']/g)) {
      stack.push(resolve(dir, m[1]));
    }
  }
  return [...seen];
};

/** A production bundle of `bundle` (`{ "<file>": ["<export>", …] }`), the bytes an app ships for those imports. */
const bundleOf = async (spec) => {
  const require = createRequire(join(root, "packages/refract/package.json"));
  const { rollup } = await import(pathToFileURL(require.resolve("rollup")).href);
  const terser = (await import(pathToFileURL(require.resolve("@rollup/plugin-terser")).href)).default;
  const source = Object.entries(spec).map(([file, names]) => `export { ${names.join(", ")} } from ${JSON.stringify(join(root, file))};`).join("\n");
  const bundle = await rollup({
    input: "\0entry",
    plugins: [
      { name: "entry", resolveId: (id) => (id === "\0entry" ? id : null), load: (id) => (id === "\0entry" ? source : null) },
      { name: "define", transform: (code) => code.replaceAll("process.env.NODE_ENV", '"production"') },
      terser(),
    ],
  });
  const { output } = await bundle.generate({ format: "es" });
  return Buffer.from(output[0].code);
};

let failures = 0;
const rows = [];
for (const [label, entry] of Object.entries(budgets)) {
  if (entry.bundle) {
    const buf = await bundleOf(entry.bundle);
    const gzip = gzipSync(buf, { level: 9 }).length;
    const over = !reportOnly && gzip > entry.maxGzip;
    if (over) failures++;
    rows.push({ label, raw: buf.length, gzip, max: entry.maxGzip, over, base: entry.measuredGzip, fixed: true });
    continue;
  }
  const files = entry.entry
    ? collectClosure(join(root, entry.entry))
    : entry.files.flatMap(resolveSpec);
  if (files.length === 0) {
    console.log(`  ✗ ${label}: no files matched ${JSON.stringify(entry.entry ?? entry.files)} — run \`pnpm -r build\` first`);
    failures++;
    continue;
  }
  const buf = Buffer.concat(files.sort().map((f) => readFileSync(f)));
  const raw = buf.length;
  const gzip = gzipSync(buf, { level: 9 }).length;
  const over = !reportOnly && entry.maxGzip != null && gzip > entry.maxGzip;
  if (over) failures++;
  rows.push({ label, raw, gzip, max: entry.maxGzip, over, base: entry.measuredGzip });
}

const kb = (n) => (n < 2048 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`);
const pad = (s, n) => s.padEnd(n);
console.log(`\n  ${pad("Surface", 40)}${pad("raw", 12)}${pad("gzip", 12)}${pad("vs base", 12)}budget`);
for (const r of rows) {
  const flag = r.over ? "✗" : "✓";
  const budget = r.max != null ? `${kb(r.max)}${r.over ? " — OVER" : ""}` : "(report)";
  const delta = r.base == null ? "(none)" : `${r.gzip >= r.base ? "+" : "-"}${kb(Math.abs(r.gzip - r.base))}`;
  console.log(`  ${flag} ${pad(r.label, 38)}${pad(kb(r.raw), 12)}${pad(kb(r.gzip), 12)}${pad(delta, 12)}${budget}`);
}

if (record && failures === 0) {
  for (const r of rows) {
    budgets[r.label].measuredGzip = r.gzip;
    if (!r.fixed) budgets[r.label].maxGzip = Math.ceil((r.gzip * 1.15) / 1024) * 1024;
  }
  writeFileSync(budgetPath, `${JSON.stringify(budgets, null, 2)}\n`);
  console.log("\nrecorded measuredGzip and budgets (measured + 15%, rounded up to 1 KB) in size-budget.json");
}

if (failures > 0) {
  console.log(`\n✗ ${failures} surface(s) over budget. Trim the change, or raise the budget in size-budget.json if intended.`);
  process.exit(1);
}
console.log(reportOnly ? "\n(report only — budgets not enforced)" : "\n✓ all surfaces within budget");
