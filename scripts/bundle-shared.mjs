// Rollup plugin for an adapter that bundles the private shared printing package (`packages/css-print`, built before the adapter): its import is resolved to the built
// files, so it is bundled and not left external, and its modules are marked free of side effects, so a shared file the adapter does not use stays out of its bundle.
import { fileURLToPath } from "node:url";
import { dirname, resolve, sep } from "node:path";

const entry = fileURLToPath(new URL("../packages/css-print/dist/index.js", import.meta.url));
const dist = dirname(entry) + sep;

export const bundleShared = () => ({
  name: "bundle-shared",
  resolveId(source, importer) {
    if (source === "@refractkit/css-print") return { id: entry, moduleSideEffects: false };
    if (importer?.startsWith(dist) && source.startsWith(".")) return { id: resolve(dirname(importer), source), moduleSideEffects: false };
    return null;
  },
});
