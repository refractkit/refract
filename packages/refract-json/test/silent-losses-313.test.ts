// Step 313 (0.2.2 P2): what theme.json carries. A live scale step is a length in its slot's unit (R-08), `{ unknown: "var" }` names the variable, the file says which options printed it.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { validateSchema } from "@theme-registry/theme-fixtures";
import { json } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const schema = JSON.parse(readFileSync("schema/theme.schema.json", "utf8")) as R; // vitest runs in the package root
const run = async (theme: R, instance: R = {}) => {
  const r = await build(theme as never, { prefix: "df", adapters: [{ use: "json", ...instance }] } as never, { adapters: { json } });
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return JSON.parse(r.outputs["json"]!["theme.json"] as string) as R;
};

describe("1. a live scale step is a length (R-08)", () => {
  it("spacing: { base: 4, scale: 1.5, live: true } prints each step as { value, unit: px }, the CSS's rounding", async () => {
    const doc = await run({ format: 2, layout: { spacing: { base: 4, scale: 1.5, live: true } } });
    expect(doc.tokens["layout.spacing"].value).toEqual({ value: 4, unit: "px" });
    expect(doc.tokens["layout.spacing.lg"].value).toEqual({ value: 6, unit: "px" });
    expect(doc.tokens["layout.spacing.2xl"].value).toEqual({ value: 14, unit: "px" });
  });
  it("a rem slot (font size, precision 2): rem, by rootSize", async () => {
    const doc = await run({ format: 2, typography: { fontSize: { base: 16, scale: 1.25, live: true, precision: 2 } } });
    expect(doc.tokens["typography.fontSize.lg"].value).toEqual({ value: 1.25, unit: "rem" });
    expect(doc.tokens["typography.fontSize.xs"].value).toEqual({ value: 0.625, unit: "rem" });
  });
  it("a step that is not live is unchanged", async () => {
    const doc = await run({ format: 2, layout: { spacing: { base: 4, scale: 1.5 } } });
    expect(doc.tokens["layout.spacing.lg"].value).toEqual({ value: 6, unit: "px" });
  });
});

describe("5. { unknown: var } names the variable", () => {
  const theme = { format: 2, colors: { fg: { var: "--host-fg" } } };
  it("by default and with meta", async () => {
    expect((await run(theme)).tokens["colors.fg"]).toEqual({ unknown: "var", var: "--host-fg" });
    const meta = (await run(theme, { meta: true })).tokens["colors.fg"];
    expect(meta.unknown).toBe("var");
    expect(meta.var).toBe("--host-fg");
  });
  it("a token that reads it names the variable too", async () => {
    const doc = await run({ ...theme, colors: { fg: { var: "--host-fg" }, link: { ref: "colors.fg" } } });
    expect(doc.tokens["colors.link"]).toMatchObject({ unknown: "var", var: "--host-fg" });
  });
  it("a value derived from a variable names none; a plain alias chain names it (F2)", async () => {
    const doc = await run({ format: 2, colors: { fg: { var: "--host-fg" }, link: { ref: "colors.fg" }, link2: { ref: "colors.link" }, soft: { ref: "colors.fg", modifiers: [{ alpha: 0.5 }] } } });
    expect(doc.tokens["colors.fg"]).toEqual({ unknown: "var", var: "--host-fg" });
    expect(doc.tokens["colors.link"]).toEqual({ unknown: "var", var: "--host-fg" });
    expect(doc.tokens["colors.link2"]).toEqual({ unknown: "var", var: "--host-fg" });
    expect(doc.tokens["colors.soft"]).toEqual({ unknown: "var" });
  });
  it("the file validates against the schema", async () => {
    const r = await build({ ...theme, colors: { fg: { var: "--host-fg" } } } as never, { prefix: "df", adapters: [{ use: "json", meta: true, modes: true }] } as never, { adapters: { json } });
    expect(validateSchema(schema, JSON.parse(r.outputs["json"]!["theme.json"] as string))).toEqual([]);
  });
});

describe("7. the file says which options printed it", () => {
  const theme = { format: 2, colors: { ink: "#111111" } };
  it("no option on: no field (the default shape)", async () => {
    expect((await run(theme)).options).toBeUndefined();
  });
  it("the schema leaves `options` open: a later option does not fail a 0.2.2 reader", () => {
    const file = { version: 1, rootSize: 16, modes: {}, options: { meta: true, later: true }, registry: { queryUnit: "px", breakpoints: [], containers: [], states: [], axes: {} }, tokens: {}, rules: {} };
    expect(validateSchema(schema, file)).toEqual([]);
  });
  it("meta, modes, both", async () => {
    expect((await run(theme, { meta: true })).options).toEqual({ meta: true });
    expect((await run(theme, { modes: true })).options).toEqual({ modes: true });
    expect((await run(theme, { meta: true, modes: true })).options).toEqual({ meta: true, modes: true });
  });
  it("validates against the schema", async () => {
    const r = await build(theme as never, { prefix: "df", adapters: [{ use: "json", meta: true, modes: true }] } as never, { adapters: { json } });
    expect(validateSchema(schema, JSON.parse(r.outputs["json"]!["theme.json"] as string))).toEqual([]);
  });
});
