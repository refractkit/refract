// Step 113b: until the CSS adapter prints utilities (M2.5.T2.S1) it declares `utilities: false`: one warning per instance, and no utility CSS (never a silent gap).
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { ref } from "@refractkit/core";
import { css } from "../src/index.ts";

const theme = (utilities?: true) => ({ colors: { ink: "#0e1117" }, layout: { spacing: { md: 16 } }, components: { button: { css: { padding: ref("layout.spacing.md") } } }, ...(utilities && { utilities }) });
const run = (t: object, adapters: object[]) => build(t as never, { prefix: "df", adapters } as never, { adapters: { css } } as never);

describe("utilities with the css adapter", () => {
  it("utilities: true gives one warning per instance and no utility CSS", async () => {
    const r = await run(theme(true), [{ use: "css" }, { use: "css", name: "second", out: "second" }]);
    const n = r.model!.rules.filter((x) => x.owner.kind === "utility").length;
    expect(n).toBeGreaterThan(0);
    expect(r.messages.filter((m) => m.level !== "note").map((m) => [m.level, m.code, m.path, m.problem])).toEqual([
      ["warning", "build.not-yet", "adapters[0]", `utilities are built but css doesn't print them yet: the instance css leaves out the theme's ${n} utility rules`],
      ["warning", "build.not-yet", "adapters[1]", `utilities are built but css doesn't print them yet: the instance second leaves out the theme's ${n} utility rules`],
    ]);
    // the sheet is the one of the theme without the key
    const sheet = (x: typeof r) => (x.outputs["css"] as Record<string, string>)["theme.css"]!;
    expect(sheet(r)).toContain(".df-button");
    expect(sheet(r)).not.toMatch(/\.df-(p|bg|text|hover)/);
    expect(sheet(r)).toBe(sheet(await run(theme(), [{ use: "css" }])));
  });
});
