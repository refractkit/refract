// The Sass harness: files into a temp folder, one entry compiled by a real Dart Sass of the given version (aliased dev dependencies, exact versions).
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The floor's two sides, the latest 1.x and the latest 2.x. */
export const VERSIONS = { "1.49.11": "sass-1.49.11", "1.50.0": "sass-1.50.0", "1.x": "sass-1", "2.x": "sass-2" } as const;
export type Version = keyof typeof VERSIONS;

export interface Compiled {
  ok: boolean;
  css: string;
  /** Everything the compiler wrote to stderr: the error, warnings, deprecations. */
  stderr: string;
}

const RUNNER = fileURLToPath(new URL("./compile.cjs", import.meta.url));

/** The version a compiler says it is: what an alias really installs. */
export const versionOf = (version: Version): string => execFileSync(process.execPath, [RUNNER, VERSIONS[version]], { encoding: "utf8" });

export async function compile(files: Readonly<Record<string, string | Uint8Array>>, entry: string, version: Version): Promise<Compiled> {
  const dir = mkdtempSync(join(tmpdir(), "refract-sass-"));
  try {
    for (const [path, contents] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), contents);
    }
    return await new Promise((done, fail) => {
      // the runner sits in this package, so the alias resolves from it
      const child = spawn(process.execPath, [RUNNER, VERSIONS[version], join(dir, entry)]);
      let css = "";
      let stderr = "";
      child.stdout.on("data", (d) => (css += d));
      child.stderr.on("data", (d) => (stderr += d));
      child.on("error", fail);
      child.on("close", (code) => done({ ok: code === 0, css, stderr }));
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const MANY = fileURLToPath(new URL("./compile-many.cjs", import.meta.url));

export interface Outcome {
  ok: boolean;
  css: string;
  /** The error's message; "" when it compiled. */
  error: string;
  /** Everything the compiler said: the error, warnings, deprecations. */
  said: string;
}

/** Many entries of one folder of files, compiled by one process. `stderr` is what the process itself wrote there. */
export async function compileMany(files: Readonly<Record<string, string>>, entries: readonly string[], version: Version): Promise<{ results: Outcome[]; stderr: string }> {
  const dir = mkdtempSync(join(tmpdir(), "refract-sass-"));
  try {
    for (const [path, contents] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), contents);
    }
    return await new Promise((done, fail) => {
      const child = spawn(process.execPath, [MANY, VERSIONS[version], ...entries.map((e) => join(dir, e))]);
      let out = "";
      let stderr = "";
      child.stdout.setEncoding("utf8").on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (stderr += d));
      child.on("error", fail);
      child.on("close", (code) => (code === 0 ? done({ results: JSON.parse(out), stderr }) : fail(new Error(stderr))));
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
