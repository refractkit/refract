// S55 item 10: `@refractkit/core/theme.schema.json` is the raw theme's JSON Schema (the JSON form), emitted from the one schema by the emitter the config schema uses.
// Written compact (a pretty-printed one is 2 MB). Drift fails here; regenerate with `UPDATE_THEME_SCHEMA=1 pnpm --filter @refractkit/core test theme-schema`.
import { Ajv2020 } from "ajv/dist/2020.js";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { emitJsonSchema } from "../src/core/schema/index";
import { RawThemeJson } from "../src/subsystems/index";

const FILE = fileURLToPath(new URL("../schema/theme.schema.json", import.meta.url));
const generated = (): string => JSON.stringify(emitJsonSchema(RawThemeJson, { id: "https://refractkit.com/schema/theme.json" })) + "\n";
if (process.env["UPDATE_THEME_SCHEMA"]) writeFileSync(FILE, generated());

const validate = new Ajv2020({ strict: true, allErrors: true }).compile(JSON.parse(readFileSync(FILE, "utf8")) as object);
const read = (f: string): Record<string, unknown> => JSON.parse(readFileSync(golden(...f.split("/")), "utf8")) as Record<string, unknown>;

describe("theme.schema.json (S55 item 10)", () => {
  it("is never regenerated in CI", () => expect(process.env["CI"] !== undefined && process.env["UPDATE_THEME_SCHEMA"] !== undefined).toBe(false));
  it("is the emitted schema (golden: a stale file fails)", () => expect(readFileSync(FILE, "utf8")).toBe(generated()));
  it("accepts the JSON themes of the fixtures", () => {
    for (const f of ["json/theme.json", "json/brand-blue.json", "extras/json/extras.json", "extras/json/shapes.json", "harmony/json/harmony.json", "structures/json/structures.json"]) expect(validate(read(f)), `${f}: ${JSON.stringify(validate.errors?.slice(0, 2))}`).toBe(true);
  });
  it("the file the $schema path names exists, and the export maps to it", () => {
    const pkg = JSON.parse(readFileSync(fileURLToPath(new URL("../package.json", import.meta.url)), "utf8")) as { exports: Record<string, string> };
    expect(pkg.exports["./theme.schema.json"]).toBe("./schema/theme.schema.json");
    expect(readFileSync(fileURLToPath(new URL("../schema/theme.schema.json", import.meta.url)), "utf8").length).toBeGreaterThan(1000);
  });
  it("accepts a theme that names the schema", () => expect(validate({ $schema: "./node_modules/@refractkit/core/schema/theme.schema.json", format: 2, colors: { ink: "#111" } })).toBe(true));
  it("rejects a bad theme: a wrong format, an unknown key, a wrong value", () => {
    expect(validate({ format: 1, colors: {} })).toBe(false);
    expect(validate({ format: 2, colours: {} })).toBe(false);
    expect(validate({ format: 2, colors: { ink: [1, 2, 3] } })).toBe(false);
  });
});
