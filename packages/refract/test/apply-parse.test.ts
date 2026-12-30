// M1.T6.S27a (step 181a): `apply` utility names read against the catalogue (ADR 0004 decision 2, ADR 0008 decision 5, Q1014, Q1016).
import { describe, expect, it } from "vitest";
import { applyIndex, kindReads, parseApply } from "../src/core/apply";
import type { ApplyEnv } from "../src/core/apply";
import { remapApply } from "../src/core/model/apply-expand";
import { catalogueOf } from "../src/core/index";
import { CORE_STATES } from "../src/core/grammar/conditions";
import { SUBSYSTEMS } from "../src/subsystems/index";

const env: ApplyEnv = {
  catalogue: catalogueOf(SUBSYSTEMS),
  tokens: [
    "colors.brand.600", "colors.brand.700", "colors.white", "colors.surface.raised",
    "layout.spacing.sm", "layout.spacing.md", "layout.spacing.lg", "layout.sizes.md", "layout.sizes.control.md",
    "borders.radius", "borders.radius.md", "borders.radius.full",
    "typography.fontSize.sm", "typography.fontWeight.bold", "typography.fontFamily.body",
    "effects.opacity.disabled", "effects.shadow.sm",
  ],
  breakpoints: ["sm", "md", "lg"],
  containers: { card: ["sm", "md"] },
  modes: { theme: ["light", "dark"], density: ["comfortable", "compact"], size: ["sm", "xl"], dense: [true, false] },
  onOff: ["dense"],
  states: [...CORE_STATES],
  environments: ["reduced-motion", "motion-safe", "forced-colors", "more-contrast", "print", "rtl", "ltr"],
  isKind: (kind, text) => kindReads(SUBSYSTEMS, kind, text),
};
const ix = applyIndex(env);
const one = (text: string) => {
  const r = parseApply(text, ix);
  expect(r.problems).toEqual([]);
  return r.utilities[0]!;
};
const problem = (text: string) => {
  const r = parseApply(text, ix);
  expect(r.utilities).toEqual([]);
  return r.problems[0]!;
};

describe("utility names", () => {
  it("reads a token by the short's default domain, kebab rest = path below", () => {
    expect(one("px-md").declarations).toEqual([{ property: "paddingInline", value: { ref: "layout.spacing.md" } }]);
    expect(one("bg-brand-600").declarations).toEqual([{ property: "backgroundColor", value: { ref: "colors.brand.600" } }]);
    expect(one("bg-surface-raised").declarations).toEqual([{ property: "backgroundColor", value: { ref: "colors.surface.raised" } }]);
    expect(one("rounded-md").declarations).toEqual([{ property: "borderRadius", value: { ref: "borders.radius.md" } }]);
    expect(one("text-sm").declarations).toEqual([{ property: "fontSize", value: { ref: "typography.fontSize.sm" } }]);
    expect(one("text-white").declarations).toEqual([{ property: "color", value: { ref: "colors.white" } }]);
    expect(one("font-bold").declarations).toEqual([{ property: "fontWeight", value: { ref: "typography.fontWeight.bold" } }]);
    expect(one("font-body").declarations).toEqual([{ property: "fontFamily", value: { ref: "typography.fontFamily.body" } }]);
  });
  it("reads the short's one domain, and any other token by its full path (ADR 0007 d4 rules 2-3)", () => {
    expect(one("w-md").declarations).toEqual([{ property: "width", value: { ref: "layout.sizes.md" } }]);
    expect(one("w-layout-spacing-md").declarations).toEqual([{ property: "width", value: { ref: "layout.spacing.md" } }]);
    expect(one("h-control-md").declarations).toEqual([{ property: "height", value: { ref: "layout.sizes.control.md" } }]);
    const p = problem("w-sm"); // layout.spacing.sm exists, layout.sizes.sm doesn't: no fallback, so adding sizes.sm never renames it
    expect(p.problem).toContain("layout.spacing.sm");
    expect(p.fix).toBe("write its full path: w-layout-spacing-sm");
  });
  it("a keyword and a short-domain token with one name is an error naming both, unless the token's value is the keyword's (ADR 0007 d4, ADR 0008 d3)", () => {
    const same = applyIndex({ ...env, values: new Map([["borders.radius.full", "9999px"]]) });
    expect(parseApply("rounded-full", same).problems).toEqual([]);
    expect(parseApply("rounded-full", same).utilities[0]!.declarations).toEqual([{ property: "borderRadius", value: { ref: "borders.radius.full" } }]);
    const other = parseApply("rounded-full", applyIndex({ ...env, values: new Map([["borders.radius.full", "12px"]]) }));
    expect(other.utilities).toEqual([]);
    expect(other.problems[0]!.problem).toContain("borders.radius.full");
    const p = problem("rounded-full");
    expect(p.problem).toContain('the keyword "9999px"');
    expect(p.problem).toContain("borders.radius.full");
    expect(one("rounded-borders-radius-full").declarations).toEqual([{ property: "borderRadius", value: { ref: "borders.radius.full" } }]);
  });
  it("reads a short alone as its domain's own token, keywords, bare classes and multi-property shorts", () => {
    expect(one("rounded").declarations).toEqual([{ property: "borderRadius", value: { ref: "borders.radius" } }]);
    expect(one("w-full").declarations).toEqual([{ property: "width", value: "100%" }]);
    expect(one("flex").declarations).toEqual([{ property: "display", value: "flex" }]);
    expect(one("hidden").declarations).toEqual([{ property: "display", value: "none" }]);
    expect(one("cursor-pointer").declarations).toEqual([{ property: "cursor", value: "pointer" }]);
    expect(one("size-full").declarations).toEqual([{ property: "width", value: "100%" }, { property: "height", value: "100%" }]);
  });
  it("reads arbitrary values, `_` as a space, and tells a length from a colour on a shared short", () => {
    expect(one("p-[13px]").declarations).toEqual([{ property: "padding", value: "13px" }]);
    expect(one("text-[14px]").declarations).toEqual([{ property: "fontSize", value: "14px" }]);
    expect(one("text-[#fff]").declarations).toEqual([{ property: "color", value: "#fff" }]);
    expect(one("text-[red]").declarations).toEqual([{ property: "color", value: "red" }]);
    expect(one("text-[color:var(--x)]").declarations).toEqual([{ property: "color", value: { var: "--x" } }]);
    expect(one("text-[length:var(--x)]").declarations).toEqual([{ property: "fontSize", value: { var: "--x" } }]);
    expect(one("bg-[var(--x)]").declarations).toEqual([{ property: "backgroundColor", value: { var: "--x" } }]);
    expect(problem("text-[var(--x)]").fix).toContain("text-[color:var(--x)]");
    expect(one("bg-[oklch(60%_0.1_250)]").declarations).toEqual([{ property: "backgroundColor", value: "oklch(60% 0.1 250)" }]);
  });
  it("names the nearest utility for an unknown one, and refuses ! and negatives with a fix", () => {
    expect(problem("bg-brand-60").fix).toContain('"bg-brand-600"');
    expect(problem("px-xl").problem).toContain("not a utility");
    expect(problem("!p-md").problem).toContain("important");
    expect(problem("bg-brand-600/50").problem).toContain("opacity modifier");
  });
});

describe("prefixes", () => {
  it("maps states (kebab), breakpoints, containers, modes, widths and environments", () => {
    expect(one("hover:bg-brand-700").condition).toEqual({ state: ["hover"] });
    expect(one("focus-visible:bg-brand-700").condition).toEqual({ state: ["focusVisible"] });
    expect(one("md:px-lg").condition).toEqual({ at: { min: "md" } });
    expect(one("@card/md:px-lg").condition).toEqual({ container: { card: "md" } });
    expect(one("dark:bg-brand-700").condition).toEqual({ mode: { theme: "dark" } });
    expect(one("density=compact:px-sm").condition).toEqual({ mode: { density: "compact" } });
    expect(one("max-md:px-sm").condition).toEqual({ at: { max: "md" } });
    expect(one("md:max-lg:px-sm").condition).toEqual({ at: { min: "md", max: "lg" } });
    expect(one("dense:px-sm").condition).toEqual({ mode: { dense: true } });
    expect(one("dense=off:px-sm").condition).toEqual({ mode: { dense: false } });
    expect(one("rtl:px-sm").condition).toEqual({ env: ["rtl"] });
    expect(one("reduced-motion:p-md").condition).toEqual({ env: ["reduced-motion"] });
    expect(one("md:hover:bg-brand-700").condition).toEqual({ state: ["hover"], at: { min: "md" } });
    expect(one("hover:md:bg-brand-700").condition).toEqual({ state: ["hover"], at: { min: "md" } }); // any order (Q1026)
  });
  it("reads literal widths (M1.T6.S28), and points other forms at the Refract one", () => {
    expect(one("min-[700px]:px-lg").condition).toEqual({ at: { min: "700px" } });
    expect(one("max-[700px]:px-lg").condition).toEqual({ at: { max: "700px" } });
    expect(one("md:max-[50rem]:px-lg").condition).toEqual({ at: { min: "md", max: "50rem" } }); // as written: the model writes it as px (Q1029)
    expect(problem("min-[wide]:px-lg").problem).toContain("min-[wide]");
    expect(problem("max-[700]:px-lg").problem).toContain("max-[700]");
    expect(problem("min-[700px]:min-[800px]:px-lg").problem).toContain("two breakpoints");
    expect(problem("before:px-lg").fix).toContain("pseudo");
    expect(problem("group-hover:px-lg").fix).toContain("within");
    expect(problem("aria-busy:px-lg").fix).toContain("busy:");
  });
  it("asks for mode=value when a bare name is also a breakpoint, and names the nearest prefix", () => {
    const p = problem("sm:px-md");
    expect(p.problem).toContain("a breakpoint");
    expect(p.fix).toContain('"size=sm:"');
    expect(one("size=sm:px-md").condition).toEqual({ mode: { size: "sm" } });
    expect(problem("hovr:px-md").fix).toContain('"hover"');
    expect(problem("focusVisible:px-md").fix).toContain("focus-visible");
    expect(problem("@card/xl:px-md").problem).toContain("not a size");
  });
});

describe("a list", () => {
  it("lists the short's tokens for a name far from any", () => {
    expect(problem("p-enormous").fix).toBe("p reads layout.spacing: sm, md, lg");
  });
  it("reads every utility and reports each bad one alone", () => {
    const r = parseApply("px-md  py-sm hover:bg-brand-700 nope", ix);
    expect(r.utilities.map((u) => u.text)).toEqual(["px-md", "py-sm", "hover:bg-brand-700"]);
    expect(r.problems.map((p) => p.text)).toEqual(["nope"]);
  });
});

describe("arbitrary values by kind (Q1016)", () => {
  it("a length property takes lengths, a colour property colours", () => {
    expect(one("p-[1rem_2px]").declarations).toEqual([{ property: "padding", value: "1rem 2px" }]);
    expect(one("p-[calc(1rem_+_2px)]").declarations).toEqual([{ property: "padding", value: "calc(1rem + 2px)" }]);
    expect(problem("p-[blue]").problem).toContain("not a length");
    expect(problem("bg-[12px]").problem).toContain("not a colour");
  });
});

describe("negatives (Q1028)", () => {
  const neg = (path: string) => ({ join: ["calc(-1 * ", { ref: path }, ")"] });
  it("a token or a variable reads negated as the join the tokens helper writes", () => {
    expect(one("-mt-md").declarations).toEqual([{ property: "marginTop", value: neg("layout.spacing.md") }]);
    expect(one("-inset-x-sm").declarations).toEqual([{ property: "insetInline", value: neg("layout.spacing.sm") }]);
    expect(one("md:-mx-lg")).toMatchObject({ condition: { at: { min: "md" } }, declarations: [{ property: "marginInline", value: neg("layout.spacing.lg") }] });
    expect(one("-mt-[var(--x)]").declarations).toEqual([{ property: "marginTop", value: { join: ["calc(-1 * ", { var: "--x" }, ")"] } }]);
  });
  it("an arbitrary value flips each number's sign as text and wraps each function", () => {
    expect(one("-mt-[2px]").declarations).toEqual([{ property: "marginTop", value: "-2px" }]);
    expect(one("-mt-[-2px]").declarations).toEqual([{ property: "marginTop", value: "2px" }]);
    expect(one("-mt-[0]").declarations).toEqual([{ property: "marginTop", value: "0" }]);
    expect(one("-m-[1rem_2rem]").declarations).toEqual([{ property: "margin", value: "-1rem -2rem" }]);
    expect(one("-m-[1rem_min(2px,1vw)]").declarations).toEqual([{ property: "margin", value: "-1rem calc(-1 * min(2px,1vw))" }]);
  });
  it("Tailwind's negative shorts beyond margins and inset: z, outline-offset, tracking", () => {
    const e: ApplyEnv = { ...env, tokens: [...env.tokens, "effects.zIndex.modal", "borders.offset.sm", "typography.letterSpacing.tight"] };
    const x = applyIndex(e);
    const read = (t: string) => parseApply(t, x).utilities[0]!.declarations;
    expect(read("-z-modal")).toEqual([{ property: "zIndex", value: neg("effects.zIndex.modal") }]);
    expect(read("-outline-offset-sm")).toEqual([{ property: "outlineOffset", value: neg("borders.offset.sm") }]);
    expect(read("-tracking-tight")).toEqual([{ property: "letterSpacing", value: neg("typography.letterSpacing.tight") }]);
  });
  it("a short whose entry takes no negative, or a keyword (bracketed too), is an error naming what was written", () => {
    const p = problem("-p-md");
    expect(p.problem).toBe('"-p-md": padding takes no negative');
    expect(p.fix).toBe("negatives are for bottom, end, indent, inset, inset-be, inset-bs, inset-x, inset-y, left, m, mb, mbe, mbs, me, ml, mr, ms, mt, mx, my, order, outline-offset, right, scroll-m, scroll-mb, scroll-mbe, scroll-mbs, scroll-me, scroll-ml, scroll-mr, scroll-ms, scroll-mt, scroll-mx, scroll-my, start, top, tracking, underline-offset, z");
    expect(problem("-m-auto").problem).toBe('"-m-auto": "auto" is a keyword, which has no negative');
    expect(problem("-mt-[auto]").problem).toBe('"-mt-[auto]": "auto" is a keyword, which has no negative');
    expect(problem("-flex").problem).toBe('"-flex": display takes no negative');
  });
  it("a name error quotes the negative and suggests one", () => {
    expect(problem("-mt-huge").problem).toBe('"-mt-huge" is not a utility of this theme');
    expect(problem("-mt-m").fix).toBe('did you mean "-mt-md"?');
    expect(problem("-mt-sm-x").problem).toContain('"-mt-sm-x"');
    expect(problem("-md:mx-lg").fix).toContain("md:-mx-md");
  });
});

describe("remapApply", () => {
  const origins = new Map([
    ["components.b.css.padding", { path: "components.b.apply", utility: "p-md" }],
    ["components.b.when[0]", { path: "components.b.apply", utility: "dark:md:p-lg" }],
    ["components.b.when[0].css.padding", { path: "components.b.apply", utility: "dark:md:p-lg" }],
  ]);
  const m = (path: string) => ({ code: "x.y", level: "error" as const, path, problem: "bad", fix: "f" });
  it("a message at a written path or under it points at the apply, naming the utility; the longest path wins", () => {
    expect(remapApply(m("components.b.css.padding"), origins)).toMatchObject({ path: "components.b.apply", problem: "p-md: bad" });
    expect(remapApply(m("components.b.when[0].if"), origins)).toMatchObject({ path: "components.b.apply", problem: "dark:md:p-lg: bad" });
  });
  it("a message elsewhere is left as it is (a hand-written neighbour is not relabelled)", () => {
    expect(remapApply(m("components.b.css.paddingInline"), origins)).toEqual(m("components.b.css.paddingInline"));
    expect(remapApply(m("components.b.css.padding2"), origins)).toEqual(m("components.b.css.padding2"));
  });
});
