// M1.T6.S27b (step 181): `apply` prints what the same component written with `css`, `states`, `at` and `when` prints (ADR 0004 decision 2, Q1014, Q1016).
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { canonCss } from "@theme-registry/theme-fixtures";
import { ref, tokens } from "@theme-registry/refract";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (theme: R) => build(theme as never, { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
const sheet = async (theme: R): Promise<string[]> => {
  const r = await run(theme);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return canonCss(((r.outputs["css"] ?? {}) as Record<string, string>)["theme.css"]!) as unknown as string[];
};
const problems = async (theme: R): Promise<string[]> => (await run(theme)).messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}: ${m.problem}`);

const foundations: R = {
  format: 2,
  breakpoints: { md: 768 },
  modes: { theme: { values: ["light", "dark"] } },
  colors: { brand: { ladder: "#6d28d9" }, white: "#ffffff" },
  layout: { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4, lg: 6 } } },
  borders: { radius: { sm: 4, md: 8 } },
  effects: { opacity: { disabled: 0.45 } },
};

describe("the personas T3 button, apply against css", () => {
  const byApply: R = {
    ...foundations,
    components: {
      button: {
        element: "button",
        apply: "inline-flex items-center gap-xs py-xs px-md rounded-sm bg-brand-600 text-white cursor-pointer hover:bg-brand-700 disabled:opacity-disabled md:px-lg dark:bg-brand-500",
      },
    },
  };
  const byCss: R = {
    ...foundations,
    components: {
      button: {
        element: "button",
        css: {
          display: "inline-flex",
          alignItems: "center",
          gap: ref("layout.spacing.xs"),
          paddingBlock: ref("layout.spacing.xs"),
          paddingInline: ref("layout.spacing.md"),
          borderRadius: ref("borders.radius.sm"),
          backgroundColor: ref("colors.brand.600"),
          color: ref("colors.white"),
          cursor: "pointer",
        },
        states: { hover: { css: { backgroundColor: ref("colors.brand.700") } }, disabled: { css: { opacity: ref("effects.opacity.disabled") } } },
        at: { md: { css: { paddingInline: ref("layout.spacing.lg") } } },
        when: [{ if: { mode: { theme: "dark" } }, css: { backgroundColor: ref("colors.brand.500") } }],
      },
    },
  };
  it("prints the same theme.css", async () => {
    expect(await sheet(byApply)).toEqual(await sheet(byCss));
  });
});

describe("apply beside css", () => {
  it("merges into the same block: a hand-written states.hover and hover: in apply are one entry", async () => {
    const mixed: R = { ...foundations, components: { chip: { apply: "px-md hover:text-white", css: { display: "inline-flex" }, states: { hover: { css: { backgroundColor: ref("colors.brand.700") } } } } } };
    // apply's declarations come first, then the css keys (a css key wins as written)
    const plain: R = { ...foundations, components: { chip: { css: { paddingInline: ref("layout.spacing.md"), display: "inline-flex" }, states: { hover: { css: { color: ref("colors.white"), backgroundColor: ref("colors.brand.700") } } } } } };
    expect(await sheet(mixed)).toEqual(await sheet(plain));
  });
  it("apply inside a state block and on an axis value", async () => {
    const a: R = { ...foundations, components: { tag: { apply: "px-sm", states: { hover: { apply: "bg-brand-700" } }, axes: { tone: { solid: { apply: "bg-brand-600 text-white" }, soft: { apply: "bg-brand-100" } } } } } };
    const b: R = {
      ...foundations,
      components: { tag: { css: { paddingInline: ref("layout.spacing.sm") }, states: { hover: { css: { backgroundColor: ref("colors.brand.700") } } }, axes: { tone: { solid: { css: { backgroundColor: ref("colors.brand.600"), color: ref("colors.white") } }, soft: { css: { backgroundColor: ref("colors.brand.100") } } } } } },
    };
    expect(await sheet(a)).toEqual(await sheet(b));
  });
});

describe("order: css last, a shorthand before its longhands", () => {
  // canonCss gives one "layer | selector | declaration" line per declaration
  const lines = async (theme: R): Promise<string[]> => (await sheet(theme)).filter((l) => l.includes("| .df-b |")).map((l) => l.split(" | ")[2]!.split(":")[0]!);
  it("apply's declarations print before css, so a css longhand wins over an apply shorthand", async () => {
    expect(await lines({ ...foundations, components: { b: { apply: "p-md", css: { paddingInline: "2rem" } } } })).toEqual(["padding", "padding-inline"]);
  });
  it("inside one apply a shorthand prints before its longhand, whatever the written order", async () => {
    expect(await lines({ ...foundations, components: { b: { apply: "px-lg p-md" } } })).toEqual(["padding", "padding-inline"]);
  });
});

describe("where apply sits", () => {
  it("an on/off mode: dense: and dense=on: are the mode's true value", async () => {
    const base: R = { ...foundations, modes: { ...foundations["modes"], dense: { values: [true] } } };
    const plain = await sheet({ ...base, components: { b: { when: [{ if: { mode: { dense: true } }, css: { padding: ref("layout.spacing.sm") } }] } } });
    expect(await sheet({ ...base, components: { b: { apply: "dense:p-sm" } } })).toEqual(plain);
    expect(await sheet({ ...base, components: { b: { apply: "dense=on:p-sm" } } })).toEqual(plain);
  });
  it("a block the holder writes nested (states.hover.at.md) takes md:hover:", async () => {
    const a: R = { ...foundations, components: { b: { apply: "md:hover:px-lg", states: { hover: { at: { md: { css: { color: ref("colors.white") } } } } } } } };
    const b: R = { ...foundations, components: { b: { states: { hover: { at: { md: { css: { paddingInline: ref("layout.spacing.lg"), color: ref("colors.white") } } } } } } } };
    expect(await sheet(a)).toEqual(await sheet(b));
  });
  it("inside states.hover, a hover: prefix is the block itself", async () => {
    const a: R = { ...foundations, components: { b: { states: { hover: { apply: "hover:text-white" } } } } };
    const b: R = { ...foundations, components: { b: { states: { hover: { css: { color: ref("colors.white") } } } } } };
    expect(await sheet(a)).toEqual(await sheet(b));
  });
  it("pseudo blocks, global elements and a mixin holding only apply", async () => {
    const a: R = { ...foundations, colors: { ...foundations["colors"], mixins: { paint: { apply: "bg-brand-600" } } }, globals: { elements: { a: { apply: "text-brand-600" } } }, components: { b: { use: ["colors.mixins.paint"], pseudo: { before: { apply: "bg-brand-700", css: { content: '""' } } } } } };
    const b: R = { ...foundations, colors: { ...foundations["colors"], mixins: { paint: { css: { backgroundColor: ref("colors.brand.600") } } } }, globals: { elements: { a: { css: { color: ref("colors.brand.600") } } } }, components: { b: { use: ["colors.mixins.paint"], pseudo: { before: { css: { backgroundColor: ref("colors.brand.700"), content: '""' } } } } } };
    expect(await sheet(a)).toEqual(await sheet(b));
  });
  it("a part or an axis value named apply is content, not a utility list", async () => {
    const a: R = { ...foundations, components: { b: { parts: { root: { apply: "px-md" }, apply: { css: { color: ref("colors.white") } } } } } };
    const b: R = { ...foundations, components: { b: { parts: { root: { css: { paddingInline: ref("layout.spacing.md") } }, apply: { css: { color: ref("colors.white") } } } } } };
    expect(await sheet(a)).toEqual(await sheet(b));
  });
});

describe("child themes override one utility by path (Q1025)", () => {
  const parent: R = { ...foundations, components: { button: { apply: "px-md bg-brand-600 hover:bg-brand-700" } } };
  const whole = (button: R): R => ({ ...foundations, components: { button } });
  it("a child css overrides the parent's utility under the same condition; the rest is kept", async () => {
    const child = await sheet({ format: 2, extends: parent, components: { button: { css: { paddingInline: "2rem" }, states: { hover: { css: { backgroundColor: ref("colors.brand.800") } } } } } });
    expect(child).toEqual(await sheet(whole({ css: { paddingInline: "2rem", backgroundColor: ref("colors.brand.600") }, states: { hover: { css: { backgroundColor: ref("colors.brand.800") } } } })));
  });
  it("a child's null removes it, and a child's apply changes only what it names", async () => {
    expect(await sheet({ format: 2, extends: parent, components: { button: { css: { paddingInline: null } } } })).toEqual(await sheet(whole({ css: { backgroundColor: ref("colors.brand.600") }, states: { hover: { css: { backgroundColor: ref("colors.brand.700") } } } })));
    expect(await sheet({ format: 2, extends: parent, components: { button: { apply: "px-lg" } } })).toEqual(await sheet(whole({ apply: "px-lg bg-brand-600 hover:bg-brand-700" })));
  });
});

describe("negatives (Q1028)", () => {
  it("-mt-md prints what the hand-written tokens join prints: calc(-1 * var(…))", async () => {
    const a = await sheet({ ...foundations, components: { b: { apply: "-mt-md md:-mx-lg" } } });
    const b = await sheet({ ...foundations, components: { b: { css: { marginTop: tokens`calc(-1 * ${ref("layout.spacing.md")})` }, at: { md: { css: { marginInline: tokens`calc(-1 * ${ref("layout.spacing.lg")})` } } } } } });
    expect(a).toEqual(b);
    expect(a.some((l) => l.endsWith("margin-top: calc(-1 * var(--df-spacing-md))"))).toBe(true);
  });
  it("arbitrary negatives print valid CSS: signs flipped, functions wrapped", async () => {
    const a = await sheet({ ...foundations, components: { b: { apply: "-m-[1rem_2rem] -inset-[0] hover:-mt-[var(--x)]" } } });
    expect(a.filter((l) => l.includes("| .df-b")).map((l) => l.split(" | ").pop())).toEqual(["margin: -1rem -2rem", "inset: 0", "margin-top: calc(-1 * var(--x))"]);
  });
  it("a child theme overrides a parent's negative by path", async () => {
    const parent: R = { ...foundations, components: { b: { apply: "-mt-md px-md" } } };
    const child = await sheet({ format: 2, extends: parent, components: { b: { apply: "-mt-sm" } } });
    expect(child).toEqual(await sheet({ ...foundations, components: { b: { apply: "-mt-sm px-md" } } }));
  });
});

describe("errors point at apply", () => {
  it("two utilities on one property under one condition are the duplicate error at the apply", async () => {
    const p = await problems({ ...foundations, components: { b: { apply: "md:hover:px-lg md:hover:px-sm" } } });
    expect(p).toEqual(["condition.duplicate components.b.apply: md:hover:px-sm and md:hover:px-lg both set paddingInline under one condition"]);
  });
  it("a property apply and css both set is the duplicate error", async () => {
    const p = await problems({ ...foundations, components: { b: { apply: "px-md", css: { paddingInline: "1rem" } } } });
    expect(p).toEqual(["condition.duplicate components.b.apply: px-md sets paddingInline, which css sets too"]);
  });
  it("an unknown utility names the nearest", async () => {
    const p = await problems({ ...foundations, components: { b: { apply: "bg-brand-60" } } });
    expect(p).toEqual([expect.stringContaining('value.unknown-utility components.b.apply: bg-brand-60: "bg-brand-60" is not a utility')]);
  });
  it("an arbitrary value of the wrong kind fails at apply, naming the utility", async () => {
    const p = await problems({ ...foundations, components: { b: { apply: "p-[1px_blue]" } } });
    expect(p).toEqual(['value.unknown-utility components.b.apply: p-[1px_blue]: "1px blue" is not a length value']);
  });
});
