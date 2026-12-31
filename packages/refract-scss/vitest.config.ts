import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // the shared printing package is tested from its sources, as in the css adapter
  resolve: { alias: [{ find: /^@refractkit\/css-print$/, replacement: fileURLToPath(new URL("../css-print/src/index.ts", import.meta.url)) }] },
  test: { include: ["test/**/*.test.ts"], testTimeout: 20_000 },
});
