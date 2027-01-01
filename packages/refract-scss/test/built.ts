// A theme built by the css and scss adapters, with the model and core an adapter is handed, and the two ways the tests read a module through a real Sass.
import { expect } from "vitest";
import { defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import type { Core, ThemeModel } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import type { Fixture } from "@refractkit/conformance";
import { css } from "@refractkit/css";
import { scss } from "../src/index.js";
import { compileMany } from "./sass.js";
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
export async function built(theme: R, themes?: Fixture["themes"], options: R = {}): Promise<Built> {
  let seen: { model: ThemeModel; core: Core } | undefined;
  const spy = defineAdapter({
    name: "model-spy",
    api: 2,
    capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" },
    print: (model, core, ctx) => {
      if (ctx.brand === undefined) seen = { model, core };
      return [];
    },
  });
  const r = (await build(theme as never, { prefix: "df", ...(themes && { themes }), adapters: [{ use: css }, { use: "scss", ...options }, { use: "model-spy" }] } as never, { adapters: { css, scss, "model-spy": spy } } as never)) as R;
  expect(r.messages.filter((m: R) => m.level === "error")).toEqual([]);
  return { r, files: r.outputs.scss, sheet: r.outputs.css["theme.css"], manifest: JSON.parse(r.files["manifest.json"]), ...seen! };
}

export interface Case {
  files: Record<string, string>;
  /** The stylesheet, which loads the module as `df`. */
  body: string;
}
export type Result = { ok: true; css: string } | { ok: false; error: string };

const HEAD = ["color", "map", "math", "meta"].map((m) => `@use "sass:${m}";\n`).join("") + '@use "api" as df;\n';

/** Every case compiled by one process of the version; one that compiles says nothing. */
export async function compileAll(cases: readonly Case[], version: Version): Promise<Result[]> {
  const files = Object.fromEntries(cases.flatMap((c, i) => Object.entries({ ...c.files, "scss/probe.scss": `${HEAD}${c.body}` }).filter(([path]) => path.endsWith(".scss")).map(([path, text]) => [`${i}/${path}`, text])));
  const { results, stderr } = await compileMany(files, cases.map((_, i) => `${i}/scss/probe.scss`), version);
  expect([stderr, ...results.filter((r) => r.ok).map((r) => r.said)].join("")).toBe("");
  return results.map((r) => (r.ok ? { ok: true, css: r.css } : { ok: false, error: r.error }));
}

/** A compile that must succeed: each `x { k: "…"; v: …; }` of it under its key. */
export function leaves(result: Result): Map<string, string> {
  expect(result.ok ? "" : result.error).toBe("");
  return new Map([...(result as { css: string }).css.matchAll(/k: "([^"]*)";\s+v: (.*);\n/g)].map((m) => [m[1]!, m[2]!]));
}

/** The first line of the message a compile stopped with. */
export const message = (result: Result): string => (result.ok ? "(compiled)" : result.error.split("\n")[0]!);
