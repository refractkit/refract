import { defineConfig } from "vitest/config";
import { coreRange } from "./scripts/core-range.mjs";

export default defineConfig({
  define: { __CORE_RANGE__: JSON.stringify(coreRange()) },
  test: { include: ["test/**/*.test.ts"], testTimeout: 240000, hookTimeout: 240000, fileParallelism: false },
});
