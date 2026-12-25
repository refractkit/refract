// Reproducible perf benchmark for 0.2: times a full `build()` of the golden theme through the CSS adapter (raw theme to
// `theme.css`), so a performance number has a committed source anyone can re-run: `pnpm bench` (or `node scripts/bench.mjs`).
// Zero deps beyond the workspace; requires a prior `pnpm build` (it reads the packages' dist) and Node >= 24 (the theme file is TypeScript, loaded by type stripping).
//
// Method: warm up, then take the MEDIAN of N runs in V8 (Node). The theme file is imported once, so what is timed is the build, not the load.
// Numbers scale with theme size and hardware: treat them as order-of-magnitude.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync } from "node:fs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const coreDist = join(root, "packages/refract/dist/build.esm.js");
const cssDist = join(root, "packages/refract-css/dist/index.esm.js");
if (!existsSync(coreDist) || !existsSync(cssDist)) {
  console.error("bench: the packages are not built; run `pnpm build` first");
  process.exit(1);
}
const { build } = await import(pathToFileURL(coreDist).href);
const { css } = await import(pathToFileURL(cssDist).href);
const theme = (await import(pathToFileURL(join(root, "packages/theme-fixtures/golden/theme/theme.ts")).href)).default;

const N = 200;
const WARMUP = 30;
// the golden build's config (packages/theme-fixtures/golden/refract.config.ts) cut to the CSS adapter
const config = { prefix: "df", adapters: [{ use: "css", forcedColors: true }] };
const run = async () => {
  const r = await build(theme, config, { adapters: { css } });
  const errors = r.messages.filter((m) => m.level === "error");
  if (errors.length) throw new Error(`bench: the theme does not build (${errors[0].code ?? errors[0].message})`);
  return r;
};

const timeIt = async (fn) => {
  const t0 = process.hrtime.bigint();
  await fn();
  return Number(process.hrtime.bigint() - t0) / 1e6; // ms
};
const stats = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return { median: s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2, p95: s[Math.floor(s.length * 0.95)], min: s[0] };
};

const first = await run();
for (let i = 0; i < WARMUP; i++) await run();
const ms = [];
for (let i = 0; i < N; i++) ms.push(await timeIt(run));
const c = stats(ms);
const f = (n) => `${n.toFixed(3)} ms`;
const file = first.outputs.css?.["theme.css"] ?? "";
const rules = (file.match(/\{/g) || []).length;

console.log(`\n  refract perf: golden theme (${rules} blocks · ${file.length} bytes of theme.css)`);
console.log(`  ${N} runs in V8 (Node ${process.version}), median:\n`);
console.log(`  build() + css adapter   median ${f(c.median)}   p95 ${f(c.p95)}   min ${f(c.min)}\n`);
