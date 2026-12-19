// M1.T5.S13 (step 155): a responsive axis's breakpoint rule prints as an ordinary part rule: the generated axis's attribute inside the breakpoint's media.
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import type { Rule } from "@theme-registry/refract/adapter";
import { printPartRule } from "../src/selectors.ts";

describe("responsive axes print (S13)", () => {
  it("[data-<p>-<component>-<axis>-<bp>] inside @media (width >= <bp>)", async () => {
    const theme = { format: 2, breakpoints: { md: "768px" }, components: { btn: { css: { padding: "4px" }, axes: { size: { $responsive: true, sm: { css: { paddingInline: "2px" } }, md: {} } } } } };
    const r = await build(theme as never, { prefix: "df", adapters: [] } as never);
    const m = r.model!;
    const rule = m.rules.find((x) => x.owner.kind === "part" && (x.condition.axis as Record<string, string> | undefined)?.["size-md"] === "sm") as Rule;
    const printed = printPartRule(rule, m.context, "df")!;
    expect(printed).toHaveLength(1);
    expect(printed[0]!.selector).toContain('[data-df-btn-size-md="sm"]');
    expect(printed[0]!.wrappers).toEqual(["@media (width >= 768px)"]);
    const plain = m.rules.find((x) => x.owner.kind === "part" && (x.condition.axis as Record<string, string> | undefined)?.["size"] === "sm") as Rule;
    expect(printPartRule(plain, m.context, "df")![0]!.selector).toContain('[data-df-btn-size="sm"]');
  });
});
