// The adapter's message codes: json reports none, so it declares none; a report added to its sources fails here until it is declared.
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { scanReports } from "@theme-registry/theme-fixtures/report-codes";
import { json } from "../src/index.ts";

describe("the codes json declares", () => {
  it("are the codes its sources report", () => {
    const found = scanReports(fileURLToPath(new URL("../src", import.meta.url)), "json");
    const declared = Object.keys(json.codes ?? {}).sort();
    expect(found.built).toEqual([]);
    expect([...new Set(found.sites.map((s) => s.code))].sort()).toEqual(declared);
    expect([...new Set(found.literals)].sort()).toEqual(declared);
  });
  it("so a json.* line of the config's messages is no message code", async () => {
    const r = await build({ format: 2, colors: { ink: "#111111" } } as never, { prefix: "df", adapters: ["json"], messages: { "json.left-out": "off" } } as never, { adapters: { json } } as never);
    expect(r.messages.filter((m) => m.code.startsWith("config.message-")).map((m) => m.code)).toEqual(["config.message-code"]);
  });
});
