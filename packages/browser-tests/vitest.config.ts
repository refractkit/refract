import { defineConfig } from "vitest/config";

// One test file runs at a time: each opens its own headless browser, and a three-engine run on a busy machine is easier to read in order.
export default defineConfig({ test: { include: ["test/**/*.test.ts"], testTimeout: 120000, hookTimeout: 120000, fileParallelism: false } });
