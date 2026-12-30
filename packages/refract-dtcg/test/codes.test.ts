// The adapter's message codes: what the sources report is what `codes` declares, and the config's `messages` can switch each note off or raise it.
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { scanReports } from "@theme-registry/theme-fixtures/report-codes";
import { dtcg } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe("the codes dtcg declares", () => {
  const found = scanReports(fileURLToPath(new URL("../src", import.meta.url)), "dtcg");
  const declared = Object.keys(dtcg.codes ?? {}).sort();
  it("are the codes its sources report, none built from parts", () => {
    expect(found.built).toEqual([]);
    expect([...new Set(found.sites.map((s) => s.code))].sort(), "a new code also needs its place in packages/refract/test/codes-reported: add it to NAMED in lists.ts with the test that asserts it, or write a probe in probes.ts").toEqual(declared);
    expect([...new Set(found.literals)].sort()).toEqual(declared);
  });
  it("give every report its level: no report writes one", () => {
    expect(found.sites.filter((s) => s.level !== undefined)).toEqual([]);
  });
});

// a theme that extends nothing, with `partial: true` and a token over `{ var }`
const theme: R = { format: 2, colors: { ink: "#111111", out: { var: "--brand" } } };
const run = (messages?: R) => build(theme as never, { prefix: "df", adapters: [{ use: "dtcg", partial: true }], ...(messages !== undefined && { messages }) } as never, { adapters: { dtcg } } as never);
const levels = (r: Awaited<ReturnType<typeof run>>) => Object.fromEntries(r.messages.filter((m) => m.code.startsWith("dtcg.") || m.code.startsWith("config.message-")).map((m) => [m.code, m.level]));

describe("the config's messages over dtcg's codes", () => {
  it("each prints at its declared level", async () => {
    expect(levels(await run())).toEqual({ "dtcg.left-out": "note", "dtcg.left-out-count": "note", "dtcg.partial-no-parent": "note" });
  });
  it("switches a note off and raises another", async () => {
    expect(levels(await run({ "dtcg.left-out": "off", "dtcg.left-out-count": "warning", "dtcg.partial-no-parent": "error" }))).toEqual({ "dtcg.left-out-count": "warning", "dtcg.partial-no-parent": "error" });
  });
  it("answers a misspelt code with the nearest", async () => {
    const m = (await run({ "dtcg.left-ot": "off" })).messages.find((x) => x.code === "config.message-unknown");
    expect(m?.fix).toBe('did you mean "dtcg.left-out"?');
  });
});
