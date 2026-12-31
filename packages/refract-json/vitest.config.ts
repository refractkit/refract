import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The examples corpus (`rules.test.ts`) imports the library by its package name, as the examples do. The DTCG adapter's shapes are read from the source the bundle takes them from (rollup.config.mjs), so the tests test what ships.
export default defineConfig({
  resolve: { alias: [{ find: /^@refractkit\/core$/, replacement: fileURLToPath(new URL("../refract/src/index.ts", import.meta.url)) }, { find: /^@refractkit\/dtcg$/, replacement: fileURLToPath(new URL("../refract-dtcg/src/shapes.ts", import.meta.url)) }] },
  test: { include: ["test/**/*.test.ts"], testTimeout: 20_000 },
});
