import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { goldenBlue, goldenTheme } from "../src/fixtures-data.ts";
// @ts-expect-error the script is plain JavaScript
import { render } from "../scripts/sync-fixtures.mjs";

// the private fixtures package is a sibling folder, not a dependency of the published package
const load = async (f: string) => ((await import(pathToFileURL(fileURLToPath(new URL(`../../theme-fixtures/golden/theme/${f}`, import.meta.url))).href)) as { default: unknown }).default;

describe("the bundled fixtures match packages/theme-fixtures", () => {
  it("the worked example and its blue island are the golden's", async () => {
    expect(goldenTheme).toEqual(await load("theme.ts"));
    expect(goldenBlue).toEqual(await load("brand-blue.ts"));
  });
  it("src/fixtures-data.ts is what scripts/sync-fixtures.mjs writes", async () => {
    expect(readFileSync(new URL("../src/fixtures-data.ts", import.meta.url), "utf8")).toBe(await render());
  });
});
