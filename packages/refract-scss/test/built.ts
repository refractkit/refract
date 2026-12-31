// A theme built by the css and scss adapters, with the model and core an adapter is handed, and the two ways the tests read a module through a real Sass.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "vitest";
import { defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import type { Core, ThemeModel } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import type { Fixture } from "@refractkit/conformance";
import { css } from "@refractkit/css";
import { scss } from "../src/index.js";
import { VERSIONS as PACKAGES } from "./sass.js";
import type { Version } from "./sass.js";

export type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export const VERSIONS: Version[] = ["1.50.0", "1.x", "2.x"];

export interface Built {
  r: R;
  files: Record<string, string>;
  sheet: string;
  manifest: R;
  model: ThemeModel;
  core: Core;
}
export async function built(theme: R, themes?: Fixture["themes"]): Promise<Built> {
  let seen: { model: ThemeModel; core: Core } | undefined;
  const spy = defineAdapter({
    name: "model-spy",
    capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" },
    print: (model, core, ctx) => {
      if (ctx.brand === undefined) seen = { model, core };
      return [];
    },
  });
  const r = (await build(theme as never, { prefix: "df", ...(themes && { themes }), adapters: [{ use: css }, { use: "scss" }, { use: "model-spy" }] } as never, { adapters: { css, scss, "model-spy": spy } } as never)) as R;
  expect(r.messages.filter((m: R) => m.level === "error")).toEqual([]);
  return { r, files: r.outputs.scss, sheet: r.outputs.css["theme.css"], manifest: JSON.parse(r.files["manifest.json"]), ...seen! };
}

const RUNNER = fileURLToPath(new URL("./compile-many.cjs", import.meta.url));
export interface Case {
  files: Record<string, string>;
  /** The stylesheet, which loads the module as `df`. */
  body: string;
}
export type Result = { ok: true; css: string } | { ok: false; error: string };

const HEAD = ["color", "map", "math", "meta"].map((m) => `@use "sass:${m}";\n`).join("") + '@use "api" as df;\n';

/** Every case compiled by one process of the version; nothing may be written on stderr. */
export async function compileAll(cases: readonly Case[], version: Version): Promise<Result[]> {
  const dir = mkdtempSync(join(tmpdir(), "refract-sass-"));
  try {
    const entries = cases.map(({ files, body }, i) => {
      for (const [path, contents] of Object.entries({ ...files, "scss/probe.scss": `${HEAD}${body}` })) {
        mkdirSync(dirname(join(dir, `${i}`, path)), { recursive: true });
        writeFileSync(join(dir, `${i}`, path), contents);
      }
      return join(dir, `${i}`, "scss/probe.scss");
    });
    const [code, out, err] = await new Promise<[number | null, string, string]>((done, fail) => {
      const child = spawn(process.execPath, [RUNNER, PACKAGES[version], ...entries]);
      let stdout = "";
      let stderr = "";
      child.stdout.setEncoding("utf8").on("data", (d) => (stdout += d));
      child.stderr.on("data", (d) => (stderr += d));
      child.on("error", fail);
      child.on("close", (c) => done([c, stdout, stderr]));
    });
    expect([code, err]).toEqual([0, ""]);
    return JSON.parse(out) as Result[];
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** A compile that must succeed: each `x { k: "…"; v: …; }` of it under its key. */
export function leaves(result: Result): Map<string, string> {
  expect(result.ok ? "" : result.error).toBe("");
  return new Map([...(result as { css: string }).css.matchAll(/k: "([^"]*)";\s+v: (.*);\n/g)].map((m) => [m[1]!, m[2]!]));
}

/** The first line of the message a compile stopped with. */
export const message = (result: Result): string => (result.ok ? "(compiled)" : result.error.split("\n")[0]!);
