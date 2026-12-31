import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import scss from "../src/index.js";
import { compile, VERSIONS, versionOf } from "./sass.js";
import type { Version } from "./sass.js";

const THEME = { format: 2, colors: { ink: "#111111" } };
const printed = async (instance: Record<string, unknown> = {}): Promise<Record<string, string>> => {
  const r = await build(THEME as never, { prefix: "df", adapters: [{ use: scss, ...instance }] } as never);
  expect(r.messages.filter((m) => m.level !== "note")).toEqual([]);
  return r.outputs["scss"] as Record<string, string>;
};
const ENTRIES = ["scss/_theme.scss", "scss/_api.scss"];
const PASSING = (Object.keys(VERSIONS) as Version[]).filter((v) => v !== "1.49.11");

it("each alias is the compiler it says", () => {
  expect([versionOf("1.49.11"), versionOf("1.50.0")]).toEqual(["1.49.11", "1.50.0"]);
  expect(versionOf("1.x")).toMatch(/^1\.(?!49\.|50\.)\d+\./);
  expect(versionOf("2.x")).toMatch(/^2\./);
});

describe("the version guard", () => {
  it("both entries load it first", async () => {
    const files = await printed();
    for (const e of ENTRIES) expect(files[e]!.split("\n").find((l) => !l.startsWith("//")), e).toBe('@use "guard";');
  });
  it("both entries fail on 1.49.11 with the guard's text", async () => {
    const files = await printed();
    for (const e of ENTRIES) {
      const r = await compile(files, e, "1.49.11");
      expect(r.ok, e).toBe(false);
      expect(r.stderr, e).toContain("Refract's SCSS needs Dart Sass 1.50.0 or later");
      expect(r.stderr, e).toContain("npm i -D sass@latest, or npm i -D sass-embedded@latest");
    }
  });
  for (const version of PASSING)
    it(`both entries compile on ${version} with nothing on stderr, the API to nothing`, async () => {
      const files = await printed();
      expect(await compile(files, "scss/_theme.scss", version)).toMatchObject({ ok: true, stderr: "" });
      expect(await compile(files, "scss/_api.scss", version)).toEqual({ ok: true, css: "", stderr: "" });
    });
});

describe("banner", () => {
  it("one that is a comment already is kept; one that only starts and ends like a comment can't add a rule", async () => {
    expect((await printed({ banner: "/* done */" }))["scss/_theme.scss"]).toMatch(/^\/\* done \*\/\n/);
    const r = await compile(await printed({ banner: "/* a */ .x{y:z} /* b */" }), "scss/_theme.scss", "2.x");
    expect(r.css.replace(/\/\*[\s\S]*?\*\//g, "")).not.toContain("y:");
  });
  const banner = "Acme #{1 + 1} */ theme\nsecond line";
  it("reaches the theme's CSS, unevaluated, and nothing of it the API's", async () => {
    const files = await printed({ banner });
    for (const f of Object.keys(files).filter((p) => p.startsWith("scss/"))) expect(files[f], f).toMatch(/^\/[/*] Acme /);
    for (const version of PASSING) {
      const theme = await compile(files, "scss/_theme.scss", version);
      expect(theme.stderr, version).toBe("");
      expect(theme.css, version).toContain("Acme # {1 + 1} * / theme");
      expect(await compile(files, "scss/_api.scss", version), version).toEqual({ ok: true, css: "", stderr: "" });
    }
  });
});
