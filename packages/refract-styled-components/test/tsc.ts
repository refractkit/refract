// The types as an app's compiler reads them.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

/** What `tsc` says about the app's `files`, one entry a message. */
export function typecheck(root: string, files: readonly string[], options: object): string[] {
  writeFileSync(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { ...options, target: "ES2022", jsx: "react-jsx", strict: true, noUnusedLocals: true, noUnusedParameters: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noEmit: true, skipLibCheck: false, types: [] }, files }));
  const t = spawnSync(process.execPath, [createRequire(import.meta.url).resolve("typescript/bin/tsc"), "-p", "tsconfig.json"], { cwd: root, encoding: "utf8" });
  // every declaration is checked (no skipLibCheck); what is wrong inside styled-components' own, for want of its peers' types, is not this module's
  return t.stdout.split(/\n(?=\S)/).filter((l) => l.trim() !== "" && !l.includes("node_modules/styled-components/dist/"));
}
