// Rollup plugin for an adapter that bundles the private shared printing package (`packages/css-print`, built before the adapter): its import is resolved to the built
// files, so it is bundled and not left external, and its modules are marked free of side effects, so a shared file the adapter does not use stays out of its bundle.
import { existsSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve, sep } from "node:path";

const entry = fileURLToPath(new URL("../packages/css-print/dist/index.js", import.meta.url));
const dist = dirname(entry) + sep;
const source = fileURLToPath(new URL("../packages/css-print/src", import.meta.url));

/** Stops the build when the shared package's `dist` is older than its sources: the adapter would bundle the old code without a word. */
function assertCurrent() {
  const built = existsSync(entry) ? statSync(entry).mtimeMs : 0;
  const newer = readdirSync(source, { recursive: true }).filter((f) => statSync(join(source, f)).isFile() && statSync(join(source, f)).mtimeMs > built);
  if (newer.length > 0) throw new Error(`packages/css-print/dist is older than its sources (${newer.join(", ")}): run \`pnpm --filter @refractkit/css-print build\``);
}

export const bundleShared = () => ({
  name: "bundle-shared",
  buildStart: assertCurrent,
  resolveId(source, importer) {
    if (source === "@refractkit/css-print") return { id: entry, moduleSideEffects: false };
    if (importer?.startsWith(dist) && source.startsWith(".")) return { id: resolve(dirname(importer), source), moduleSideEffects: false };
    return null;
  },
});
