// Leaves one declaration file in an adapter's `dist`: the entry's. For a package whose entry names no type of its internal modules, whose declarations would ship for nothing and name the private shared package. Run at the end of
// a package's build, from its folder, before `gen-dcts.mjs`.
import { readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const dist = join(process.cwd(), "dist");
const inner = /(?:\bfrom\s*|\bimport\(?\s*)["'](\.[^"']*|@refractkit\/css-print)["']/.exec(readFileSync(join(dist, "index.d.ts"), "utf8"));
if (inner !== null) throw new Error(`dist/index.d.ts refers to ${inner[1]}: ship that declaration, or keep its type out of the entry`);
for (const f of readdirSync(dist, { recursive: true })) if (f.endsWith(".d.ts") && f !== "index.d.ts") rmSync(join(dist, f));
