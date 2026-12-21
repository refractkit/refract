// Steps 129a/129b (M1.T4.S9): the derivation data the css adapter writes (the `data` of `derivations.js`, 129b; `derivations.json` while it was part 1) against the golden's `derivations.json` (hand-traced, M1.T0.S10), key by key.
// Exclusions: `EXCLUDED` below, by name.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { loadModule } from "./load-module.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const worked = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
const blue = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "brand-blue.ts")).href)).default as R;
const want = JSON.parse(readFileSync(golden("expected", "css-only", "derivations.json"), "utf8")) as { data: R; functions: string[] };

/** What only a later step prints, by JSON path prefix: `sets` selectors (M1.T5.S7). None of the golden's keys is one yet: the worked example has no `sets` rule. */
const EXCLUDED: string[] = [];
const excluded = (path: string): boolean => EXCLUDED.some((p) => path.startsWith(p));

/** Every leaf path where the two differ (a missing key, an extra key, a different value). */
function diff(got: unknown, expected: unknown, path = ""): string[] {
  if (excluded(path)) return [];
  if (Array.isArray(got) && Array.isArray(expected)) return got.length !== expected.length ? [`${path}: length ${got.length} != ${expected.length}`] : got.flatMap((g, i) => diff(g, expected[i], `${path}/${i}`));
  if (got !== null && expected !== null && typeof got === "object" && typeof expected === "object") {
    const g = got as R;
    const e = expected as R;
    return [...new Set([...Object.keys(g), ...Object.keys(e)])].flatMap((k) => (!(k in g) ? [`${path}/${k}: missing`] : !(k in e) ? [`${path}/${k}: extra`] : diff(g[k], e[k], `${path}/${k}`)));
  }
  return got === expected ? [] : [`${path}: ${JSON.stringify(got)} != ${JSON.stringify(expected)}`];
}

const built = async () => {
  const theme = await worked();
  const r = await build(theme as never, { prefix: "df", themes: [{ name: "diffract", theme }, { name: "blue", theme: await blue(), route: "island" }], adapters: ["css"] } as never, { adapters: { css }, theme: "diffract" } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return r.outputs["css"] as Record<string, string>;
};

const dataOf = async (): Promise<R> => ((await loadModule(await built())) as { data: R }).data;

describe("the derivation data against the golden's derivations.json", () => {
  it("is printed with the theme's call only, next to theme.css, as a module and its types", async () => {
    expect(Object.keys(await built())).toEqual(["scopes/blue.css", "theme.css", "css-data.json", "derivations.js", "derivations.d.ts", "_runtime.js", "_runtime.d.ts", "index.js", "index.d.ts", "components/button.js", "components/button.d.ts"]);
  });
  it("equals the golden's data key by key (no exclusion: the worked example has no `sets` rule)", async () => {
    expect(diff(await dataOf(), want.data)).toEqual([]);
    expect(EXCLUDED).toEqual([]);
  });
  it("is equal to the golden's data as JSON text too (key order and spelling included)", async () => {
    expect(JSON.stringify(await dataOf())).toBe(JSON.stringify(want.data));
  });
  it("the module exports exactly the functions the golden lists, by their short names", async () => {
    const m = await loadModule(await built());
    const short = want.functions.filter((n) => n !== "color.parse" && n !== "ladder.table").map((n) => (n === "color.normalize" ? "normalize" : n === "color.parse" ? "parseColour" : n === "ladder.table" ? "ladderLightness" : n.replace(/^scale\./, "")));
    expect(Object.keys(m).filter((k) => k !== "data" && k !== "retheme").sort()).toEqual([...short].sort());
  });
  it("the data states what the sheets print: every decl value is a declaration of theme.css or scopes/blue.css, and every token of the root block is listed", async () => {
    const f = await built();
    const got = ((await loadModule(f)) as { data: R }).data;
    const root = [...f["theme.css"]!.matchAll(/^ {4}(--[\w-]+):/gm)].map((m) => m[1]!);
    const listed = new Set(Object.values(got["tokens"] as R).map((t: R) => t["variable"] as string));
    for (const v of root) if (!v.startsWith("--df-theme-") && !v.startsWith("--df-tone-") && !v.startsWith("--df-size-") && !v.startsWith("--df-_pad")) expect(listed.has(v), v).toBe(true);
    for (const [path, t] of Object.entries(got["tokens"] as R) as [string, R][])
      for (const d of t["decls"] as R[]) {
        const text = (d["text"] ?? d["value"]) as string;
        expect(`${f["theme.css"]}\n${f["scopes/blue.css"]}`.includes(`${t["variable"]}: ${text};`), `${path}: ${text}`).toBe(true);
      }
  });
  it("every expression decl lists the tokens its text reads, in text order, and no toggle", async () => {
    const got = await dataOf();
    const tokens = got["tokens"] as R;
    const byVar = new Map(Object.entries(tokens).map(([p, t]) => [(t as R)["variable"] as string, p] as const));
    for (const t of Object.values(tokens) as R[])
      for (const d of t["decls"] as R[]) {
        if (d["text"] === undefined) {
          expect(d["refs"]).toBeUndefined();
          continue;
        }
        const named = [...new Set([...(d["text"] as string).matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]!))].flatMap((v) => byVar.get(v) ?? []);
        expect(d["refs"]).toEqual(named);
        expect((d["refs"] as string[]).some((r) => /^(theme|tone|size)\./.test(r))).toBe(false);
      }
  });
});
