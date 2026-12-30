import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // The examples corpus (`config.test.ts`) imports the library by its package name.
  resolve: { alias: [{ find: /^@refractkit\/core$/, replacement: fileURLToPath(new URL("./src/index.ts", import.meta.url)) }] },
  test: {
    include: ["test/**/*.test.ts"],
    // whole builds and type checks run beside each other here: on a busy machine the default 5 s and 10 s cut off tests that take 4 s alone. A test that measures time sets its own bar.
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
