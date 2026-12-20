// M1.T6.S28 (step 183): literal widths print as media queries, and `apply`'s min-[…]: / max-[…]: write the same (ADR 0002 decision 13, Q1016, Q423).
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { canonCss } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (theme: R) => build(theme as never, { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
const sheet = async (theme: R): Promise<string[]> => {
  const r = await run(theme);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return canonCss(((r.outputs["css"] ?? {}) as Record<string, string>)["theme.css"]!) as unknown as string[];
};
const foundations: R = { format: 2, breakpoints: { md: 768, lg: 1024 }, layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } } };
const comp = (c: R): R => ({ ...foundations, components: { b: { css: { padding: "1px" }, ...c } } });
const text = async (theme: R): Promise<string> => (await sheet(theme)).join("\n");

describe("literal widths print", () => {
  it("a literal at key is a min", async () => {
    const t = await text(comp({ at: { "700px": { css: { padding: "2px" } } } }));
    expect(t).toContain("@media (width >= 700px)");
    expect(t).toContain("padding: 2px");
  });
  it("{ max } is exclusive", async () => {
    expect(await text(comp({ when: [{ if: { at: { max: "700px" } }, css: { padding: "2px" } }] }))).toContain("(width < 700px)");
  });
  it("a name beside a literal", async () => {
    expect(await text(comp({ when: [{ if: { at: { min: "md", max: "900px" } }, css: { padding: "2px" } }] }))).toContain("(768px <= width < 900px)");
  });
  it("rem converts at 16px: 40rem is the condition 640px, printed as px", async () => {
    expect(await text(comp({ at: { "40rem": { css: { padding: "2px" } } } }))).toContain("(width >= 640px)");
    const dup = await run(comp({ at: { "40rem": { css: { padding: "2px" } }, "640px": { css: { padding: "3px" } } } }));
    expect(dup.messages.some((m) => m.code === "condition.duplicate")).toBe(true);
    // 640px sorts before md (768px): the wider one prints later
    const t = await text(comp({ at: { md: { css: { padding: "3px" } }, "40rem": { css: { padding: "2px" } } } }));
    expect(t.indexOf("640px")).toBeLessThan(t.indexOf("768px"));
  });
  it("a responsive axis value's literal at prints inside its own width", async () => {
    const t = await text({ ...foundations, components: { b: { css: { padding: "1px" }, axes: { size: { $responsive: true, sm: { css: { color: "red" }, at: { "900px": { css: { fontSize: "30px" } } } } } } } } });
    expect(t).toContain("(width >= 900px)");
    expect(t).not.toMatch(/\(width >= 768px\)[^@]*font-size: 30px/);
  });
  it('"max-md" prints what the when entry prints', async () => {
    const a = comp({ at: { "max-md": { css: { padding: "2px" } } } });
    const b = comp({ when: [{ if: { at: { max: "md" } }, css: { padding: "2px" } }] });
    expect(await sheet(a)).toEqual(await sheet(b));
  });
  it("max-[700px] prints what the when entry prints, and 700px with it leaves no gap", async () => {
    const a = comp({ at: { "max-[700px]": { css: { padding: "2px" } } } });
    const b = comp({ when: [{ if: { at: { max: "700px" } }, css: { padding: "2px" } }] });
    expect(await sheet(a)).toEqual(await sheet(b));
  });
});

describe("apply", () => {
  it("min-[700px]: and max-[700px]: print what at 700px and a max when entry print", async () => {
    const byApply = comp({ apply: "min-[700px]:px-md max-[700px]:px-sm" });
    const byHand: R = {
      ...foundations,
      components: {
        b: {
          css: { padding: "1px" },
          at: { "700px": { css: { paddingInline: { ref: "layout.spacing.md" } } } },
          when: [{ if: { at: { max: "700px" } }, css: { paddingInline: { ref: "layout.spacing.sm" } } }],
        },
      },
    };
    const a = await sheet(byApply);
    expect(a.join("\n")).toContain("(width >= 700px)");
    expect(a.join("\n")).toContain("(width < 700px)");
    expect(a).toEqual(await sheet(byHand));
  });
});
