// The adapter's message codes: what the sources report is what `codes` declares, and the config's `messages` can switch each warning and note off or raise it.
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { scanReports } from "@theme-registry/theme-fixtures/report-codes";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe("the codes css declares", () => {
  // the adapter's own sources and the shared printing code it bundles
  const scans = ["../src", "../../css-print/src"].map((d) => scanReports(fileURLToPath(new URL(d, import.meta.url)), "css"));
  const found = { sites: scans.flatMap((s) => s.sites), built: scans.flatMap((s) => s.built), literals: scans.flatMap((s) => s.literals) };
  const declared = Object.keys(css.codes ?? {}).sort();
  it("are the codes its sources report, none built from parts", () => {
    expect(found.built).toEqual([]);
    expect([...new Set(found.sites.map((s) => s.code))].sort(), "a new code also needs its place in packages/refract/test/codes-reported: add it to NAMED in lists.ts with the test that asserts it, or write a probe in probes.ts").toEqual(declared);
    expect([...new Set(found.literals)].sort()).toEqual(declared);
  });
  it("give every report its level: no report writes one", () => {
    expect(found.sites.filter((s) => s.level !== undefined)).toEqual([]);
  });
});

// one theme that gets two warnings (a structure rule with no CSS form, a doubled fonts folder) and one note (a brand's own selector)
const theme: R = {
  format: 2,
  colors: { ink: "#111111" },
  typography: { fontFamily: { base: "Inter" }, fontFaces: { Inter: "/fonts/a.woff2" } },
  layout: { spacing: { base: 4 }, stacks: { bad: { direction: "row", gap: { external: "gap" } } } },
  brands: { sun: { colors: { ink: "#ffaa00" } } },
};
const run = (messages?: R) => build(theme as never, { prefix: "df", fontsBase: "/fonts", adapters: ["css"], ...(messages !== undefined && { messages }) } as never, { adapters: { css }, brandSelectors: { sun: ".sun" } } as never);
const levels = (r: Awaited<ReturnType<typeof run>>) => Object.fromEntries(r.messages.filter((m) => m.code.startsWith("css.") || m.code.startsWith("config.message-")).map((m) => [m.code, m.level]));

describe("the config's messages over css's codes", () => {
  it("each prints at its declared level", async () => {
    expect(levels(await run())).toEqual({ "css.brand-selector": "note", "css.fonts-base-doubled": "warning", "css.not-yet": "warning" });
  });
  it("switches a warning and a note off", async () => {
    expect(levels(await run({ "css.not-yet": "off", "css.brand-selector": "off", "css.no-form": "off" }))).toEqual({ "css.fonts-base-doubled": "warning" });
  });
  it("raises a warning and a note", async () => {
    expect(levels(await run({ "css.not-yet": "error", "css.brand-selector": "warning", "css.fonts-base-doubled": "off" }))).toEqual({ "css.not-yet": "error", "css.brand-selector": "warning" });
  });
  it("answers a misspelt code with the nearest", async () => {
    const r = await run({ "css.not-yte": "off" });
    const m = r.messages.find((x) => x.code === "config.message-unknown");
    expect(m?.problem).toBe("css.not-yte is not a message code of css");
    expect(m?.fix).toBe('did you mean "css.not-yet"?');
  });
});
