// The utility names 0.1 did not have: Tailwind v4's short per property, the families they are printed in, and which class of two wins.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import { applyIndex, kindReads, parseApply } from "../src/core/apply";
import { CORE_STATES } from "../src/core/grammar/conditions";
import { catalogueOf } from "../src/core/index";
import { catalogueData } from "../src/core/catalogue-data";
import { utilityName } from "../src/core/names/utility";
import { SUBSYSTEMS } from "../src/subsystems/index";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const catalogue = catalogueData(SUBSYSTEMS);
const TOKENS = ["colors.ink", "layout.spacing.md", "layout.sizes.md", "borders.width.thin", "borders.radius.md"];

/** property → [token or keyword, the class]. */
const NAMES: Record<string, [string, string]> = {
  borderStartStartRadius: ["borders.radius.md", "rounded-ss-md"],
  borderStartEndRadius: ["borders.radius.md", "rounded-se-md"],
  borderEndStartRadius: ["borders.radius.md", "rounded-es-md"],
  borderEndEndRadius: ["borders.radius.md", "rounded-ee-md"],
  borderInlineStartWidth: ["borders.width.thin", "border-s-thin"],
  borderInlineEndWidth: ["borders.width.thin", "border-e-thin"],
  borderBlockStartWidth: ["borders.width.thin", "border-bs-thin"],
  borderBlockEndWidth: ["borders.width.thin", "border-be-thin"],
  borderTopColor: ["colors.ink", "border-t-ink"],
  borderRightColor: ["colors.ink", "border-r-ink"],
  borderBottomColor: ["colors.ink", "border-b-ink"],
  borderLeftColor: ["colors.ink", "border-l-ink"],
  borderInlineColor: ["colors.ink", "border-x-ink"],
  borderBlockColor: ["colors.ink", "border-y-ink"],
  borderInlineStartColor: ["colors.ink", "border-s-ink"],
  borderInlineEndColor: ["colors.ink", "border-e-ink"],
  borderBlockStartColor: ["colors.ink", "border-bs-ink"],
  borderBlockEndColor: ["colors.ink", "border-be-ink"],
  marginBlockStart: ["layout.spacing.md", "mbs-md"],
  marginBlockEnd: ["layout.spacing.md", "mbe-md"],
  paddingBlockStart: ["layout.spacing.md", "pbs-md"],
  paddingBlockEnd: ["layout.spacing.md", "pbe-md"],
  insetBlockStart: ["layout.spacing.md", "inset-bs-md"],
  insetBlockEnd: ["layout.spacing.md", "inset-be-md"],
  minInlineSize: ["layout.sizes.md", "min-inline-md"],
  maxInlineSize: ["layout.sizes.md", "max-inline-md"],
  minBlockSize: ["layout.sizes.md", "min-block-md"],
  maxBlockSize: ["layout.sizes.md", "max-block-md"],
  flexBasis: ["layout.sizes.md", "basis-md"],
  textIndent: ["layout.spacing.md", "indent-md"],
  ...Object.fromEntries(
    ["Margin:m", "Padding:p"].flatMap((w) => {
      const [word, k] = w.split(":") as [string, string];
      return [":", "Inline:x", "Block:y", "Top:t", "Right:r", "Bottom:b", "Left:l", "InlineStart:s", "InlineEnd:e", "BlockStart:bs", "BlockEnd:be"].map((s) => {
        const [side, c] = s.split(":") as [string, string];
        return [`scroll${word}${side}`, ["layout.spacing.md", `scroll-${k}${c}-md`]];
      });
    }),
  ),
};

describe("the new shorts", () => {
  it("each property prints Tailwind's name", () => {
    for (const [property, [token, cls]] of Object.entries(NAMES)) expect(utilityName({ property, token }, catalogue, TOKENS), property).toMatchObject({ name: cls });
  });
  it("the keywords of order, underline-offset and the decoration's thickness", () => {
    for (const [property, keyword, cls] of [["order", "first", "order-first"], ["order", "last", "order-last"], ["textUnderlineOffset", "auto", "underline-offset-auto"], ["textDecorationThickness", "from-font", "decoration-from-font"]] as const)
      expect(utilityName({ property, keyword }, catalogue, TOKENS)).toMatchObject({ name: cls });
  });
  it("inline-size, block-size and the properties Tailwind has no name for keep no short", () => {
    for (const p of ["inlineSize", "blockSize", "columnRuleColor", "textEmphasisColor", "columnWidth"]) expect(catalogue.properties[p]!.shorts, p).toEqual([]);
  });
  it("block starts and ends are spacing; scroll margins and paddings and the side colours have a family each; a margin takes a negative, a padding none", () => {
    for (const [p, e] of Object.entries(catalogue.properties)) {
      const family = /^scroll(Margin|Padding)/.test(p) ? "scroll" : /^(margin|padding)Block(Start|End)$/.test(p) ? "spacing" : /^border\w+Color$/.test(p) && p !== "borderColor" ? "borderColors" : undefined;
      if (family !== undefined) expect(e.shorts.map((s) => s.family), p).toEqual([family]);
    }
    expect(catalogue.properties["scrollMarginTop"]!.negative).toBe(true);
    expect(catalogue.properties["scrollPaddingTop"]!.negative).toBeUndefined();
  });
});

const theme = (utilities: unknown): R => ({
  format: 2,
  colors: { ink: "#000000" },
  layout: { spacing: { md: 16 }, sizes: { md: 200 } },
  borders: { width: { thin: 1 }, radius: { md: 6 } },
  utilities,
});
const names = async (utilities: unknown): Promise<string[]> => {
  const r = await build(theme(utilities) as never, { adapters: [], prefix: "x" } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return (r.model?.rules ?? []).flatMap((x) => (x.owner.kind === "utility" ? [x.owner.name!.slice(2)] : []));
};

describe("the families", () => {
  it("utilities: true prints spacing, block starts and ends included, and no scroll or side colour", async () => {
    const all = await names(true);
    expect(all.filter((n) => /^-?(scroll|border-(t|r|b|l|x|y|s|e|bs|be))-/.test(n))).toEqual([]);
    for (const n of ["p-md", "mbs-md", "pbe-md", "-mbe-md", "border-ink"]) expect(all, n).toContain(n);
  });
  it("scroll and borderColors are families of their own, with a family's settings", async () => {
    expect((await names({ spacing: true })).filter((n) => /^-?scroll-/.test(n))).toEqual([]);
    const scroll = await names({ scroll: { include: { properties: ["scrollMarginTop", "scrollPadding"] }, states: ["hover"] } });
    expect(scroll.sort()).toEqual(["-scroll-mt-md", "hover:-scroll-mt-md", "hover:scroll-mt-md", "hover:scroll-p-md", "scroll-mt-md", "scroll-p-md"].sort());
    expect((await names({ borderColors: { include: { properties: ["borderTopColor", "borderBottomColor"] } } })).sort()).toEqual(expect.arrayContaining(["border-b-ink", "border-t-ink"]));
    expect((await names({ borderColors: true })).filter((n) => /-ink$/.test(n))).toHaveLength(10);
  });
  it("colors, borders and radii", async () => {
    expect((await names({ colors: true })).filter((n) => /^border-[a-z]{1,2}-/.test(n))).toEqual([]);
    const borders = await names({ borders: true, radii: true });
    for (const n of ["border-s-thin", "border-be-thin", "rounded-s-md", "rounded-ss-md"]) expect(borders, n).toContain(n);
  });
});

describe("which of two classes wins: the later rule", () => {
  it("a side after the whole, a corner after a side after all four", async () => {
    const all = await names({ borders: true, radii: true, spacing: true });
    const after = (...ns: string[]): void => {
      const at = ns.map((n) => all.indexOf(n));
      expect(at.every((i) => i >= 0), ns.join()).toBe(true);
      expect(at, ns.join(" < ")).toEqual([...at].sort((a, b) => a - b));
    };
    after("border-thin", "border-x-thin", "border-s-thin");
    after("border-thin", "border-be-thin");
    after("rounded-md", "rounded-s-md", "rounded-ss-md");
    // one corner, logical and physical: by name, as `ps` against `pl`
    after("pl-md", "ps-md");
    after("rounded-bl-md", "rounded-es-md");
    after("rounded-ss-md", "rounded-tl-md");
    after("border-l-thin", "border-s-thin");
  });
});

describe("apply reads the new words", () => {
  const ix = applyIndex({ catalogue: catalogueOf(SUBSYSTEMS), tokens: TOKENS, breakpoints: [], containers: {}, modes: {}, states: [...CORE_STATES], environments: [], isKind: (kind: string, text: string) => kindReads(SUBSYSTEMS, kind, text) });
  const one = (words: string): R => parseApply(words, ix) as unknown as R;
  it("each new name", () => {
    for (const [property, [, cls]] of Object.entries(NAMES)) {
      const text = JSON.stringify(one(cls));
      expect(text, cls).toContain(`"property":"${property}"`);
    }
  });
  it("two properties, bare numbers and negatives", () => {
    const s = JSON.stringify(one("rounded-s-md"));
    expect(s).toContain("borderStartStartRadius");
    expect(s).toContain("borderEndStartRadius");
    for (const [word, value] of [["order-3", "3"], ["-order-1", "-1"], ["underline-offset-2", "2px"], ["decoration-2", "2px"], ["border-s-2", "2px"], ["indent-0", "0"]] as const)
      expect(JSON.stringify(one(word)), word).toContain(`"value":"${value}"`);
    expect(JSON.stringify(one("-scroll-mt-md"))).toContain("calc(-1 * ");
    expect(JSON.stringify(one("-scroll-pt-md"))).toContain("takes no negative");
  });
});

describe("what apply says of a word it can't read", () => {
  const ix = applyIndex({ catalogue: catalogueOf(SUBSYSTEMS), tokens: TOKENS, breakpoints: [], containers: {}, modes: {}, states: [...CORE_STATES], environments: [], isKind: (kind: string, text: string) => kindReads(SUBSYSTEMS, kind, text) });
  const said = (word: string): string => parseApply(word, ix).problems.map((p) => `${p.problem} / ${p.fix}`).join();
  it("order-none is offered no other property's class", () => {
    expect(said("order-none")).not.toContain("border-none");
    expect(said("order-none")).toContain("order takes first, last or a number");
  });
  it("a number past the safe range is refused", () => {
    expect(said("order-9999999999999999999")).toContain("out of range");
    expect(said("order-9007199254740991")).toBe("");
  });
});
