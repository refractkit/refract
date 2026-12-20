// M1.T6.S8 (step 168): the manifest's contract part, core's, against the goldens (ADR 0005 decisions 1 and 2): `manifest`, `theme`, `fonts`, `modes`, `breakpoints`, `containers`, `tokens`, `peers`, `outputs`.
// `components`, `elements`, `scopes`, `presets`, `structures` and `utilities` are T6.S9's (empty here); the whole-file equality is T6.S10's.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { golden } from "@theme-registry/theme-fixtures";
import { defineAdapter, FIRST_PARTY_KINDS } from "@theme-registry/refract/adapter";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;
const gold = (...p: string[]): R => JSON.parse(readFileSync(golden(...p), "utf8")) as R;
// a stand-in for a second adapter (the real json instance is checked in refract-json): one file, one subpath
const other = defineAdapter({ name: "json", capabilities: { kinds: FIRST_PARTY_KINDS, cascade: "tokens" }, exports: () => ({ "./theme.json": "theme.json" }), print: (_m, _c, ctx) => (ctx.brand === undefined ? [{ path: "theme.json", contents: "{}" }] : []) });
const OWNED: string[] = ["manifest", "theme", "fonts", "modes", "breakpoints", "containers", "tokens", "peers", "outputs"];
const EMPTY = ["components", "elements", "scopes", "presets", "structures", "utilities"];
const worked = async (adapters: (R | string)[], extra: R = {}) => {
  const theme = await load("theme", "theme.ts");
  const r = await build(theme as never, { prefix: "df", themes: [{ name: "diffract", theme }, { name: "blue", theme: await load("theme", "brand-blue.ts"), route: "island" }], adapters, ...extra } as never, { adapters: { css, json: other }, theme: "diffract" } as never);
  return { r, manifest: JSON.parse(r.files["manifest.json"] as string) as R };
};
const errors = (r: { messages: { level: string; problem?: string }[] }) => r.messages.filter((m) => m.level === "error");

/** Per key, serialised: the key order is pinned at every depth (M5). */
const same = (m: R, g: R, keys: string[]): void => {
  for (const k of keys) expect(JSON.stringify(m[k]), k).toBe(JSON.stringify(g[k]));
};
const SHARED = ["manifest", "theme", "modes", "breakpoints", "containers", "tokens", "peers"];

describe("the manifest against the css-only golden", () => {
  it("every key this step owns equals the golden's, key by key, in the golden's key order", async () => {
    const { r, manifest } = await worked([{ use: "css", forcedColors: true }]);
    expect(errors(r)).toEqual([]);
    const g = gold("expected", "css-only", "manifest.json");
    expect(Object.keys(manifest)).toEqual(Object.keys(g));
    same(manifest, g, [...OWNED]);
    for (const k of EMPTY) expect(manifest[k], k).toEqual({});
  });
  it("the css-components golden's theme and outputs are equal: the components subpath is listed", async () => {
    const { manifest } = await worked([{ use: "css", forcedColors: true, files: "components" }]);
    same(manifest, gold("expected", "css-components", "manifest.json"), ["theme", "outputs", "tokens", "modes"]);
  });
  it("the full golden's contract keys are equal (its scss and styled outputs wait for their adapters)", async () => {
    const { manifest } = await worked([{ use: "css", forcedColors: true }]);
    same(manifest, gold("expected", "full", "manifest.json"), ["manifest", "theme", "modes", "breakpoints", "containers", "tokens"]);
    expect(JSON.stringify(manifest["outputs"]["css"])).toBe(JSON.stringify(gold("expected", "full", "manifest.json")["outputs"]["css"]));
  });
  it("manifest.json is the build's own file, one per theme, whatever the adapters print", async () => {
    const { r } = await worked([{ use: "css", forcedColors: true }]);
    expect(Object.keys(r.files)).toEqual(["manifest.json"]);
    expect(Object.keys(r.outputs["css"]!)).not.toContain("manifest.json");
  });
});

describe("the extras and harmony goldens", () => {
  const one = async (theme: R, prefix: string, name: string) => {
    const r = await build(theme as never, { prefix, themes: [{ name, theme }], adapters: ["css"] } as never, { adapters: { css }, theme: name } as never);
    expect(errors(r)).toEqual([]);
    return JSON.parse(r.files["manifest.json"] as string) as R;
  };
  it("extras: contract keys equal in order (containers in the order Q433 ranks them); fonts wait for T6.S21", async () => {
    const m = await one(await load("extras", "theme", "extras.ts"), "ex", "extras");
    const g = gold("extras", "expected", "manifest.json");
    same(m, g, SHARED);
    expect(Object.keys(m["containers"])).toEqual(Object.keys(g["containers"]));
    expect(JSON.stringify(m["outputs"]["css"]["options"])).toBe(JSON.stringify(g["outputs"]["css"]["options"]));
    expect(m["outputs"]["css"]["subpath"]).toBe("./theme.css"); // ./fonts.css joins with the font faces
    expect(m["fonts"]).toEqual([]);
  });
  it("harmony: tokens (the harmony members carry $extensions, Q511), theme, modes and outputs equal in order", async () => {
    const m = await one(await load("harmony", "theme", "harmony.ts"), "hm", "harmony");
    const g = gold("harmony", "expected", "manifest.json");
    same(m, g, [...SHARED, "outputs"]);
    expect(Object.values(m["tokens"]).some((t) => (t as R)["$extensions"] !== undefined)).toBe(true);
  });
});

describe("modes and options", () => {
  const modes = async (m: R) => {
    const base = await load("theme", "theme.ts");
    const theme = { ...base, modes: { ...base.modes, ...m } };
    const r = await build(theme as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
    if (r.files["manifest.json"] === undefined) throw new Error(JSON.stringify(errors(r)));
    return JSON.parse(r.files["manifest.json"] as string)["modes"] as R;
  };
  it("a mode value spelt in camelCase prints kebab in values, default and the keys of bind and scheme (Q962)", async () => {
    const m = await modes({ look: { values: ["calm", "highContrast"], default: "calm", bind: { highContrast: "(prefers-contrast: more)" } } });
    expect(m["look"]).toEqual({ attribute: "data-df-look", values: ["calm", "high-contrast"], default: "calm", bind: { "high-contrast": "(prefers-contrast: more)" } });
  });
  it("an on/off mode prints values [false, true], default false and bind under true, as the JSON printer does (Q963)", async () => {
    const m = await modes({ contrast: { values: [true], bind: { true: "(prefers-contrast: more)" } } });
    expect(m["contrast"]).toEqual({ attribute: "data-df-contrast", values: [false, true], default: false, bind: { true: "(prefers-contrast: more)" } });
  });
  it("the css defaults the manifest lists are what an instance that writes none does (Q964): one theme.css, no forced-colors fix, no baked values", async () => {
    expect(css.defaults).toEqual({ files: "single", values: "live", forcedColors: false });
    const theme = await load("theme", "theme.ts");
    const print = async (o: R) => (await build(theme as never, { prefix: "df", adapters: [{ use: "css", ...o }] } as never, { adapters: { css } } as never)).outputs["css"]!;
    const plain = await print({});
    expect(Object.keys(plain).filter((k) => k.endsWith(".css"))).toEqual(["theme.css"]); // files: "single"
    expect(plain["theme.css"]).toBe((await print({ forcedColors: false }))["theme.css"]); // forcedColors: false
    expect(plain["theme.css"]).not.toContain("forced-colors");
    expect(plain["theme.css"]).toContain("var(--df-"); // values: "live": tokens stay variables
    expect((await print({ forcedColors: true }))["theme.css"]).toContain("forced-colors");
  });
  it("options include minify when set", async () => {
    const { manifest } = await worked([{ use: "css", minify: true }]);
    expect(manifest["outputs"]["css"]["options"]).toEqual({ files: "single", values: "live", forcedColors: false, minify: true });
  });
});

describe("exports subpaths", () => {
  const withExports = (exports: Record<string, string>) => defineAdapter({ name: "x-adapter", capabilities: { kinds: FIRST_PARTY_KINDS, cascade: "tokens" }, exports: () => exports, print: (_m, _c, ctx) => (ctx.brand === undefined ? [{ path: "x.txt", contents: "" }] : []) });
  const run = async (exports: Record<string, string>, extra: R = {}) => {
    const theme = await load("theme", "theme.ts");
    return build(theme as never, { prefix: "df", adapters: [{ use: "x-adapter", ...extra }] } as never, { adapters: { "x-adapter": withExports(exports) } } as never);
  };
  it(". is the instance's folder: the main subpath of a folder instance, and . itself without one", async () => {
    const a = JSON.parse((await run({ ".": "index.js" })).files["manifest.json"] as string);
    expect(a["outputs"]["x-adapter"]["subpaths"]).toEqual(["."]);
    const b = JSON.parse((await run({ ".": "index.js", "./sub/*": "sub/*" }, { name: "pkg", out: "pkg" })).files["manifest.json"] as string);
    expect(b["outputs"]["pkg"]["subpaths"]).toEqual(["./pkg", "./pkg/sub/*"]);
  });
  it("a key that is neither . nor ./... fails the instance with adapter.failed", async () => {
    const r = await run({ "theme.css": "theme.css" });
    expect(r.messages.find((m) => m.code === "adapter.failed")?.problem).toContain('"theme.css"');
    expect(r.outputs["x-adapter"]).toBeUndefined();
  });
});

describe("the class side is not needed for the contract part", () => {
  it("a css and json build lists both outputs, in the order written, each under its own name", async () => {
    const { manifest } = await worked([{ use: "css", forcedColors: true }, "json"]);
    expect(Object.keys(manifest["outputs"])).toEqual(["css", "json"]);
    expect(manifest["outputs"]["css"]).toEqual(gold("expected", "css-only", "manifest.json")["outputs"]["css"]);
    expect(manifest["outputs"]["json"]).toEqual({ adapter: "json", subpath: "./theme.json", subpaths: ["./theme.json"], options: {} });
  });
  it("a second instance of one adapter lists its folder in front of its subpaths", async () => {
    const { manifest } = await worked([{ use: "css" }, { use: "css", name: "min", minify: true }]);
    expect(manifest["outputs"]["min"]["subpaths"]).toEqual(["./min/theme.css", "./min/scopes/*.css"]);
    expect(manifest["outputs"]["css"]["subpaths"]).toEqual(["./theme.css", "./scopes/*.css"]);
  });
  it("no adapter at all still writes the manifest, with no outputs", async () => {
    const { manifest } = await worked([]);
    expect(manifest["outputs"]).toEqual({});
    expect(manifest["tokens"]).toEqual(gold("expected", "css-only", "manifest.json")["tokens"]);
  });
});
