import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // The examples corpus (`config.test.ts`) imports the library by its package name.
  resolve: { alias: [{ find: /^@refractkit\/core$/, replacement: fileURLToPath(new URL("./src/index.ts", import.meta.url)) }] },
  test: {
    include: ["test/**/*.test.ts"],
  },
});
