import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // The examples corpus lives outside the repo and imports the library by its package name; there it has no node_modules, so the name maps to the built core.
  resolve: { alias: [{ find: /^@refractkit\/core$/, replacement: fileURLToPath(new URL("../refract/dist/index.esm.js", import.meta.url)) }] },
  test: { include: ["test/**/*.test.ts"], testTimeout: 20_000, hookTimeout: 30_000 },
});
