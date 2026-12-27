// Step 295 guard: no internal id (ADR n, a Q-number, a plan id such as M1.T8) reaches a user in anything the build writes, or in the published schema.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ID = /\b(ADR \d|Q\d{3,4}\b|M\d\.T\d|decisions? \d)/;
const hits = (text: string): string[] => text.split("\n").filter((l) => ID.test(l)).map((l) => l.trim().slice(0, 140));

describe("no plan id in what a build writes", () => {
  it("every file of a component theme (one sheet, and a sheet per component), and the published schema", async () => {
    const theme = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
    const found: string[] = [];
    for (const extra of [{}, { files: "components", forcedColors: true }]) {
      const r = await build(theme as never, { prefix: "df", adapters: [{ use: "css", ...extra }] } as never, { adapters: { css } } as never);
      expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
      for (const [adapter, files] of Object.entries(r.outputs as Record<string, Record<string, string>>))
        for (const [file, text] of Object.entries(files)) for (const h of hits(text)) found.push(`${adapter}/${file}: ${h}`);
    }
    for (const h of hits(readFileSync("../refract/schema/theme.schema.json", "utf8").replace(/,/g, ",\n"))) found.push(`theme.schema.json: ${h}`);
    expect(found).toEqual([]);
  });
});
