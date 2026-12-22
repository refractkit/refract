// M1.T6.S21 (step 207): the JSON adapter carries the font faces as data (`fonts` in theme.json, ADR 0002 decision 9); the build writes no font file.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { validateSchema } from "@theme-registry/theme-fixtures";
import { json } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const schema = JSON.parse(readFileSync("schema/theme.schema.json", "utf8")) as R; // vitest runs in the package root

const run = async (theme: R, config: R = {}) => {
  const r = await build({ format: 2, ...theme } as never, { prefix: "ft", adapters: ["json"], ...config } as never, { adapters: { json } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return { r, file: JSON.parse((r.outputs["json"] as Record<string, string>)["theme.json"]!) as R };
};

describe("theme.json fonts", () => {
  it("holds the families in written order with their faces, URLs after fontsBase, the fallback and preload; writes no font file", async () => {
    const { r, file } = await run(
      {
        typography: {
          fontFamily: { base: "Inter" },
          fontFaces: { Inter: { faces: [{ src: ["/fonts/i.woff2", "/fonts/i.woff"], weight: "100 900", preload: true }, { src: "/fonts/ii.woff2", style: "italic" }], fallback: { local: "Arial", sizeAdjust: "107%" } }, Mono: "https://x.example.com/m.woff2" },
        },
      },
      { fontsBase: "https://cdn.example.com" },
    );
    expect(validateSchema(schema, file)).toEqual([]);
    expect(file.fonts).toEqual([
      {
        family: "Inter",
        faces: [
          { src: [{ url: "https://cdn.example.com/fonts/i.woff2", format: "woff2" }, { url: "https://cdn.example.com/fonts/i.woff", format: "woff" }], weight: "100 900", display: "swap", preload: { href: "https://cdn.example.com/fonts/i.woff2", type: "font/woff2", crossorigin: "anonymous" } },
          { src: [{ url: "https://cdn.example.com/fonts/ii.woff2", format: "woff2" }], weight: "400", style: "italic", display: "swap" },
        ],
        fallback: { family: "Inter Fallback", local: "Arial", sizeAdjust: "107%" },
      },
      { family: "Mono", faces: [{ src: [{ url: "https://x.example.com/m.woff2", format: "woff2" }], weight: "400", display: "swap" }] },
    ]);
    const all = [...Object.keys(r.files), ...Object.keys(r.outputs["json"] as object)];
    expect(all.filter((f) => /\.(woff2?|ttf|otf)$/.test(f))).toEqual([]);
  });

  it("carries the family a child adds", async () => {
    const main = { format: 2, typography: { fontFamily: { base: "Inter" }, fontFaces: { Inter: "/i.woff2" } } };
    const child = { format: 2, extends: main, typography: { fontFamily: { base: "Lora" }, fontFaces: { Lora: "/l.woff2" } } };
    const r = await build(main as never, { prefix: "ft", themes: [{ name: "main", theme: main }, { name: "forest", theme: child, route: "island" }], adapters: ["json"] } as never, { adapters: { json } } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const file = JSON.parse((r.outputs["json"] as Record<string, string>)["theme.json"]!) as R;
    expect(file.fonts.map((f: R) => f.family)).toEqual(["Inter", "Lora"]);
    expect(validateSchema(schema, file)).toEqual([]);
  });

  it("has no fonts key when the theme has no faces", async () => {
    const { file } = await run({ typography: { fontFamily: { base: "system-ui" } } });
    expect(file).not.toHaveProperty("fonts");
  });
});
