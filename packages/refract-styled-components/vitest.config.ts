import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // the shared printing package is tested from its sources, and the examples corpus, outside the repo, imports core by its name: as in the css adapter
  resolve: {
    alias: [
      { find: /^@refractkit\/core$/, replacement: fileURLToPath(new URL("../refract/dist/index.esm.js", import.meta.url)) },
      { find: /^@refractkit\/css-print$/, replacement: fileURLToPath(new URL("../css-print/src/index.ts", import.meta.url)) },
    ],
  },
  // the type tests start a compiler each, slow when the whole repo's suites run beside them
  test: { include: ["test/**/*.test.ts"], testTimeout: 60_000 },
});
