// The derivations module of a build, loaded as a consumer would (a folder of its own, type: module).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** The module's `data` and its export names: the file is written to a folder of its own (type: module) and imported, as a consumer's bundler would. */
export async function loadModule(files: Record<string, string>): Promise<Record<string, any>> {
  const dir = mkdtempSync(join(tmpdir(), "refract-derivations-"));
  try {
    writeFileSync(join(dir, "package.json"), '{"type":"module"}');
    writeFileSync(join(dir, "derivations.js"), files["derivations.js"]!);
    return (await import(pathToFileURL(join(dir, "derivations.js")).href)) as Record<string, any>;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

