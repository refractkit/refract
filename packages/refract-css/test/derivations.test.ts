// Steps 129a/129b (M1.T4.S9): the derivation data the css adapter writes (the `data` of `derivations.js`, 129b; `derivations.json` while it was part 1) against the golden's `derivations.json` (hand-traced, M1.T0.S10). The golden is the data in full, every declaration of the sheet; the module writes each text once and leaves out what it can read elsewhere, so the test reads the golden's facts from it.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { loadModule } from "./load-module.ts";
import { declared, textAt, textsOf } from "./token-text.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const worked = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
const blue = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "brand-blue.ts")).href)).default as R;
const want = JSON.parse(readFileSync(golden("expected", "css-only", "derivations.json"), "utf8")) as { data: R; functions: string[] };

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
  it("says what the golden's data says: every declaration of the sheet from a token's text, every colour's value, and the rest key by key", async () => {
    const got = await dataOf();
    const full = want.data;
    const { tokens, resolved, ladders, names: _names, ...rest } = got;
    const { tokens: allTokens, resolved: allResolved, ladders: allLadders, ...allRest } = full;
    expect(rest).toEqual(allRest);
    expect(Object.keys(tokens as R)).toEqual(Object.keys(allTokens as R));
    let seen = 0;
    for (const [p, { decls, seed, ...g }] of Object.entries(allTokens as R) as [string, R][]) {
      const { text: _text, ...t } = (tokens as R)[p] as R;
      expect(t, p).toEqual({ ...g, ...(seed !== undefined && { seed: true }) });
      // an island's values are in its own file, and `retheme` writes none
      for (const d of (decls as R[]).filter((x) => x["scope"] === undefined)) {
        seen++;
        // the root shows one value for each mode, its default's; a mode's block has a toggle expression over the others
        const at = d["mode"] === undefined ? undefined : { [d["mode"] as string]: d["modeValue"] as string };
        const text = at === undefined ? textAt((tokens as R)[p]) : declared(got, (tokens as R)[p], at);
        expect(text, `${p} ${JSON.stringify(at)}`).toBe(d["text"] ?? d["value"]);
      }
    }
    expect(seen).toBeGreaterThan(Object.keys(tokens as R).length);
    expect(Object.keys(resolved as R)).toEqual(Object.keys(allResolved as R));
    for (const [p, { cells, ...g }] of Object.entries(allResolved as R) as [string, R][]) {
      const { cells: own, ...r } = (resolved as R)[p] as R;
      expect(r, p).toEqual(g);
      const said = (own as R[]).map((c) => ({ ...c, value: c["value"] ?? textAt((tokens as R)[p], c["modes"] as never) }));
      expect(said, p).toEqual((cells as R[]).filter((c) => c["scope"] === undefined).map(({ chain: _chain, ...c }) => c));
    }
    for (const [p, l] of Object.entries(allLadders as R) as [string, R][]) {
      const { labels: _labels, at: _at, ...g } = l;
      expect((ladders as R)[p], p).toEqual(g);
    }
    expect(Object.keys(ladders as R)).toEqual(Object.keys(allLadders as R));
  });
  it("holds a text once: no declaration list, no names a text reads, no colour value its token's text says, and no variable its path says", async () => {
    const js = (await built())["derivations.js"]!;
    const line = js.split("\n").find((l) => l.startsWith("export const data"))!;
    for (const key of ["decls", "refs", "chain", "variable"]) expect(line.includes(`"${key}"`), key).toBe(false);
    // (the seeds' values are as the theme writes them, with a %)
    expect(line).not.toMatch(/"value":"oklch\([\d.]+ /);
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
      for (const at of [undefined, ...(t["dep"] as string[]).flatMap((m) => (got["modes"][m]["values"] as string[]).map((v) => ({ [m]: v })))]) {
        // a value of a mode the sheet has no other text for has no declaration: its text is the root's
        const text = at === undefined ? textAt(t) : declared(got, t, at);
        expect(f["theme.css"]!.includes(`${t["variable"]}: ${text};`), `${path}: ${text}`).toBe(true);
      }
  });
  it("every variable a text reads is a token of the data or a mode's toggle", async () => {
    const got = await dataOf();
    const known = new Set([...(Object.values(got["tokens"] as R) as R[]).map((t) => t["variable"] as string), ...(Object.values(got["modes"] as R) as R[]).flatMap((m) => (m["toggles"] as [string, string][]).map((x) => x[1]))]);
    let seen = 0;
    for (const t of Object.values(got["tokens"] as R) as R[]) for (const x of textsOf(t)) for (const m of x.matchAll(/var\((--[\w-]+)/g)) {
      seen++;
      expect(known.has(m[1]!), m[1]).toBe(true);
    }
    expect(seen).toBeGreaterThan(20);
  });
});
