// Writes a `.d.cts` twin for every declaration file under a package's `dist` (R34): the packages are "type": "module", so a TypeScript consumer in CommonJS mode (node16 resolution)
// needs declarations that are not ESM-typed, all the way down: a copied entry that still imports `./x.js` would reach an ESM-typed `.d.ts` (TS1479 without `skipLibCheck`).
// In each twin the relative specifiers `./x.js` are rewritten to `./x.cjs`, which resolves to `./x.d.cts`. Run at the end of a package's build, from its folder.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const dist = join(process.cwd(), "dist");
const files = walk(dist).filter((f) => f.endsWith(".d.ts"));
if (files.length === 0) throw new Error(`${dist} has no declaration files: the declarations are built first`);
for (const f of files) {
  const text = readFileSync(f, "utf8").replace(/\b(from|import\()(\s*)"(\.{1,2}\/[^"]*)\.js"/g, '$1$2"$3.cjs"');
  writeFileSync(f.replace(/\.d\.ts$/, ".d.cts"), text);
}
