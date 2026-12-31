// Ships the declarations of the private shared printing package inside an adapter's `dist`: copies its `.d.ts` files to `dist/_print/` and points the adapter's own
// declarations there, so the published package never names the private one. Run at the end of a package's build, from its folder, before `gen-dcts.mjs`.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const source = fileURLToPath(new URL("../packages/css-print/dist", import.meta.url));
const dist = join(process.cwd(), "dist");
const shipped = join(dist, "_print");
const own = walk(dist).filter((f) => f.endsWith(".d.ts") && !f.startsWith(shipped + sep));
const shared = walk(source).filter((f) => f.endsWith(".d.ts"));
if (shared.length === 0) throw new Error(`${source} has no declaration files: build the shared package first`);
for (const f of shared) {
  const to = join(shipped, relative(source, f));
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, readFileSync(f));
}
for (const f of own) {
  const path = relative(dirname(f), join(shipped, "index.js")).split(sep).join("/");
  const text = readFileSync(f, "utf8").replace(/(\bfrom\s*|\bimport\(\s*)(["'])@refractkit\/css-print\2/g, `$1$2${path.startsWith(".") ? path : `./${path}`}$2`);
  writeFileSync(f, text);
}
const left = walk(dist).filter((f) => readFileSync(f, "utf8").includes("@refractkit/css-print"));
if (left.length > 0) throw new Error(`the private package is still named in ${left.join(", ")}`);
