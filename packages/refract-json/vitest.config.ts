import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The examples corpus (`rules.test.ts`) imports the library by its package name, as the examples do.
export default defineConfig({
  resolve: { alias: [{ find: /^@refractkit\/core$/, replacement: fileURLToPath(new URL("../refract/src/index.ts", import.meta.url)) }] },
  test: { include: ["test/**/*.test.ts"], testTimeout: 20_000 },
});
