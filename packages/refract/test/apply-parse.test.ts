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
  it("a keyword and a short-domain token with one name is an error naming both (ADR 0008 d5)", () => {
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
  it("refuses literal widths until M1.T6.S28, and points other forms at the Refract one", () => {
    expect(problem("min-[700px]:px-lg").fix).toContain("S28");
    expect(problem("before:px-lg").fix).toContain("pseudo");
    expect(problem("group-hover:px-lg").fix).toContain("within");
    expect(problem("aria-busy:px-lg").fix).toContain("busy:");
  });
  it("asks for mode=value when a bare name is also a breakpoint, and names the nearest prefix", () => {
    const p = problem("sm:px-md");
    expect(p.problem).toContain("a breakpoint");
    expect(p.fix).toContain('"size=sm"');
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
  it("read the token negated as the join the tokens helper writes, for entries the catalogue marks negative", () => {
    expect(one("-mt-md").declarations).toEqual([{ property: "marginTop", value: { join: ["calc(-1 * ", { ref: "layout.spacing.md" }, ")"] } }]);
    expect(one("-inset-x-sm").declarations).toEqual([{ property: "insetInline", value: { join: ["calc(-1 * ", { ref: "layout.spacing.sm" }, ")"] } }]);
    expect(one("-mt-[2px]").declarations).toEqual([{ property: "marginTop", value: "calc(-1 * 2px)" }]);
    expect(one("md:-mx-lg").condition).toEqual({ at: { min: "md" } });
  });
  it("a short whose entry takes no negative, or a keyword, is an error", () => {
    expect(problem("-p-md").problem).toBe('"-p-md": padding takes no negative');
    expect(problem("-m-auto").problem).toContain("is a keyword, which has no negative");
    expect(problem("-mt-huge").problem).toContain("not a utility");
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
