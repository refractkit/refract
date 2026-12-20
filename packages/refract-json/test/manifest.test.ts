// M1.T6.S8 (step 168): a JSON-only build writes the manifest's contract part with no class side (ADR 0005 decision 1), and the json instance's `outputs` entry names the files step 167's golden holds.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { golden } from "@theme-registry/theme-fixtures";
import { json } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;
const gold = (...p: string[]): R => JSON.parse(readFileSync(golden(...p), "utf8")) as R;

describe("a JSON-only build", () => {
  it("writes a manifest with the json instance, no contract, no peers, the same tokens and modes as the css-only golden", async () => {
    const theme = await load("theme", "theme.ts");
    const r = await build(theme as never, { prefix: "df", themes: [{ name: "diffract", theme }, { name: "blue", theme: await load("theme", "brand-blue.ts"), route: "island" }], adapters: ["json"] } as never, { adapters: { json }, theme: "diffract" } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const m = JSON.parse(r.files["manifest.json"] as string) as R;
    const g = gold("expected", "css-only", "manifest.json");
    expect(Object.keys(m["outputs"])).toEqual(["json"]);
    expect(m["outputs"]["json"]).toEqual({ adapter: "json", subpath: "./theme.json", subpaths: ["./theme.json", "./scopes/*.json"], options: {} });
    expect(m["peers"]).toEqual({});
    for (const k of ["manifest", "theme", "modes", "tokens"]) expect(m[k], k).toEqual(g[k]);
    // the listed subpaths are the files the instance printed, and theme.json is step 167's golden
    expect(Object.keys(r.outputs["json"]!).sort()).toEqual(["scopes/blue.json", "theme.json"]);
    expect(JSON.parse(r.outputs["json"]!["theme.json"] as string)).toEqual(gold("expected", "json-rules", "theme.json"));
  });
});
