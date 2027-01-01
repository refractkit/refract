// Step 110 (M1.T3.S10): layout's `structures` hook. The golden's rules (golden/structures/expected/theme.css, TRACE.md P1-P10) against the
// model's rules. There is no printer yet, so the model's rules are written as the printer will (a small function in this file) and
// compared with the rules PARSED from `refract.base.parts.structures` of the golden's theme.css, and with the non-column rules transcribed below as data.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { varName } from "./var-name";
import { golden } from "@theme-registry/theme-fixtures";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import type { Message } from "../src/core/messages/index";
import type { Condition, Expr, Rule } from "../src/core/model/types";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const CFG = { adapters: [], prefix: "st" } as unknown as RefractConfig;
const errors = (r: { messages: Message[] }) => r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`);
const L = { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4, lg: 6 } }, gutters: { sm: "12px", md: "24px" }, sizes: { wide: "90rem" } };
const BP = { sm: 640, md: 768, lg: 1024 };
const mk = (layout: R, more: R = {}) => ({ breakpoints: BP, layout: { ...L, ...layout }, ...more });
const rulesOf = async (t: R, cfg: RefractConfig = CFG) => {
  const r = await build(t, cfg);
  return { r, rules: r.model?.rules ?? [] };
};

// ---- the rules as the printer writes them (test-local)

const val = (e: Expr): string => {
  if (e.kind === "ref") return `var(${varName(e.path, "st")})`;
  if (e.kind !== "literal") return "?";
  const v = e.value as { kind: string; value?: unknown; unit?: string; text?: string };
  return v.kind === "length" ? `${v.value}${v.unit}` : v.kind === "css" ? v.text! : String(v.value);
};
const anchor = (p: string): string => ({ "columns.row": ".st-row", "columns.col": ".st-col", container: ".st-container" })[p.replace("layout.structures.", "")] ?? `.st-${p.replace("layout.structures.", "").replace(/^(\w+)s\./, "$1-")}`;
const sel = (r: Rule): string => {
  const a = r.condition.axis ?? {};
  const bp = r.condition.at?.min;
  // the owner says which axes a breakpoint value selects by its own attribute
  const attrs = Object.entries(a).map(([k, v]) => `:where([data-st-${r.owner.path.endsWith("container") ? "container" : "col"}-${k}${bp && r.owner.responsive?.includes(k) ? `-${bp}` : ""}="${v}"])`);
  return anchor(r.owner.path) + attrs.join("");
};
const media = (c: Condition, px: Record<string, number>): string => (c.at?.min ? `(width >= ${px[c.at.min]}px)` : c.at?.max ? `(width < ${px[c.at.max]}px)` : "");
const text = (rules: readonly Rule[], px: Record<string, number> = BP): string[] => rules.map((r) => `${media(r.condition, px)}|${sel(r)}|${r.declarations.map((d) => `${d.property}: ${val(d.value)}`).join("; ")}`);

/** The rules of `refract.base.parts.structures` in the golden's theme.css, in the same form. */
function parsed(css: string): string[] {
  const body = css.slice(css.indexOf("@layer refract.base.parts.structures {") + 1);
  const out: string[] = [];
  let m = "";
  let s = "";
  let d: string[] = [];
  for (const raw of body.split("\n").slice(1)) {
    const l = raw.trim();
    if (l.startsWith("@media")) m = l.slice(7, -2);
    else if (l.endsWith("{")) {
      s = l.slice(0, -2);
      d = [];
    } else if (l === "}" && s) {
      out.push(`${m}|${s}|${d.join("; ")}`);
      s = "";
    } else if (l === "}") m = "";
    else if (l) d.push(l.slice(0, -1));
  }
  return out;
}

describe("110a/110b: the structures golden", () => {
  it("the model's rules are theme.css's structural rules: owner anchor, condition, declarations, order", async () => {
    const mod = (await import(pathToFileURL(golden("structures", "theme", "structures.ts")).href)) as { default: R };
    const { r, rules } = await rulesOf(mod.default);
    expect(errors(r)).toEqual([]);
    const want = parsed(readFileSync(golden("structures", "expected", "theme.css"), "utf8"));
    expect(text(rules)).toEqual(want);
    // owners in P6's order, each rule's order in its owner counting from 0, the band the base's
    expect([...new Set(rules.map((x) => x.owner.path))]).toEqual([
      "layout.structures.columns.row", "layout.structures.columns.col", "layout.structures.grids.cards", "layout.structures.stacks.column", "layout.structures.stacks.bar", "layout.structures.stacks.chip", "layout.structures.container",
    ]);
    expect(rules.every((x) => x.owner.kind === "structural" && x.band === "base")).toBe(true);
    for (const o of new Set(rules.map((x) => x.owner.path))) {
      const own = rules.filter((x) => x.owner.path === o);
      expect(own.map((x) => x.order)).toEqual(own.map((_, i) => i));
      // no two rules of one owner share a tier (core's order pass assigns the real ones later)
      expect(new Set(own.map((x) => x.tier)).size).toBe(own.length);
    }
    expect(rules.filter((x) => x.owner.path.endsWith("columns.col")).every((x) => x.owner.responsive?.join() === "span,offset")).toBe(true);
    expect(rules.some((x) => x.owner.path.endsWith("container") && x.owner.responsive)).toBe(false);
  });

  it("the non-column rules, transcribed from theme.css as data (P1-P10)", async () => {
    const mod = (await import(pathToFileURL(golden("structures", "theme", "structures.ts")).href)) as { default: R };
    const { rules } = await rulesOf(mod.default);
    const got = text(rules.filter((x) => !x.owner.path.endsWith("columns.col")));
    expect(got).toEqual([
      "|.st-row|display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); column-gap: var(--st-gutter-md); row-gap: var(--st-gutter-md)",
      "|.st-grid-cards|display: grid; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); gap: var(--st-spacing-md)",
      "(width >= 768px)|.st-grid-cards|grid-template-columns: repeat(3, minmax(0, 1fr))",
      "|.st-stack-column|display: flex; flex-direction: column",
      "|.st-stack-bar|display: flex; flex-direction: row; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--st-spacing-md)",
      "(width < 640px)|.st-stack-bar|flex-direction: column; align-items: stretch",
      "|.st-stack-chip|display: inline-flex; flex-direction: row; gap: var(--st-spacing-xs)",
      "|.st-container|box-sizing: border-box; inline-size: 100%; margin-inline: auto; padding-inline: var(--st-spacing-md)",
      "(width >= 640px)|.st-container|max-inline-size: 640px",
      "(width >= 768px)|.st-container|max-inline-size: 768px",
      "(width >= 1024px)|.st-container|padding-inline: var(--st-spacing-lg)",
      "|.st-container:where([data-st-container-variant=\"wide\"])|max-inline-size: var(--st-sizes-wide)",
    ]);
  });

  it("each rule's source path is the setting that made it", async () => {
    const mod = (await import(pathToFileURL(golden("structures", "theme", "structures.ts")).href)) as { default: R };
    const { rules } = await rulesOf(mod.default);
    const src = (p: string) => rules.filter((x) => x.owner.path.endsWith(p)).map((x) => x.source);
    expect(src("columns.row")).toEqual(["layout.columns"]);
    expect(src("stacks.bar")).toEqual(["layout.stacks.bar", "layout.stacks.bar.when[0]"]);
    expect(src("grids.cards")).toEqual(["layout.grids.cards", "layout.grids.cards.when[0]"]);
    expect(src("container").slice(-1)).toEqual(["layout.container.wide"]);
    expect(rules.find((x) => x.owner.path.endsWith("columns.row"))!.declarations.map((d) => d.source)).toEqual(["layout.columns", "layout.columns.size", "layout.columns.gap", "layout.columns.gap"]);
  });
});

describe("110a: no setting, no rules; the number form; gaps; the generated container", () => {
  it("a theme with no structure setting has no structural rules (R-CORE-2)", async () => {
    expect((await rulesOf(mk({}))).rules).toEqual([]);
  });
  it("columns: 12 makes 12 spans and 12 offsets at every width and a fluid container with no inset and no cap (A0002.13)", async () => {
    const { r, rules } = await rulesOf(mk({ columns: 12 }));
    expect(errors(r)).toEqual([]);
    const row = rules.filter((x) => x.owner.path.endsWith("columns.row"));
    expect(text(row)).toEqual(["|.st-row|display: grid; grid-template-columns: repeat(12, minmax(0, 1fr))"]);
    const col = rules.filter((x) => x.owner.path.endsWith("columns.col"));
    expect(col).toHaveLength(1 + 24 * 4);
    expect(text(col)[1]).toBe("|.st-col:where([data-st-col-span=\"1\"])|grid-column-end: span 1");
    expect(text(col)[text(col).length - 1]).toBe("(width >= 1024px)|.st-col:where([data-st-col-offset-lg=\"11\"])|grid-column-start: 12");
    expect(text(rules.filter((x) => x.owner.path.endsWith("container")))).toEqual(["|.st-container|box-sizing: border-box; inline-size: 100%; margin-inline: auto"]);
    expect(rules.find((x) => x.owner.path.endsWith("container"))!.source).toBe("layout.columns");
  });
  it("gap { x, y } prints each longhand it names; one ref prints both", async () => {
    const a = await rulesOf(mk({ columns: { size: 2, gap: { x: ref("layout.gutters.sm") } } }));
    expect(text(a.rules)[0]).toBe("|.st-row|display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: var(--st-gutter-sm)");
    const b = await rulesOf(mk({ columns: { size: 2, gap: { x: ref("layout.gutters.sm"), y: "8px" } } }));
    expect(text(b.rules)[0]).toContain("column-gap: var(--st-gutter-sm); row-gap: 8px");
  });
  it("a stack with `inline`, a `when` entry and a grid keep their declarations in the table's order", async () => {
    const { r, rules } = await rulesOf(mk({ stacks: { s: { inline: true, wrap: "wrap", align: "center", when: [{ if: { at: "md" }, inline: false }, { if: { at: { max: "sm" } }, gap: 4 }] } }, grids: { g: { autoRows: "1fr", templateRows: "auto", alignContent: "end" } } }));
    expect(errors(r)).toEqual([]);
    expect(text(rules)).toEqual([
      "|.st-grid-g|display: grid; grid-template-rows: auto; grid-auto-rows: 1fr; align-content: end",
      "|.st-stack-s|display: inline-flex; flex-direction: column; align-items: center; flex-wrap: wrap",
      "(width < 640px)|.st-stack-s|gap: 4px",
      "(width >= 768px)|.st-stack-s|display: flex",
    ]);
  });
});

describe("110b: the container", () => {
  const cont = async (container: R, more: R = {}) => {
    const { r, rules } = await rulesOf(mk({ container }, more));
    return { r, rules, t: text(rules.filter((x) => x.owner.path.endsWith("container"))) };
  };
  it("fixed steps through the widths from each breakpoint up, capped by a breakpoint name or px", async () => {
    expect((await cont({ base: "fixed" })).t).toEqual(["|.st-container|box-sizing: border-box; inline-size: 100%; margin-inline: auto", "(width >= 640px)|.st-container|max-inline-size: 640px", "(width >= 768px)|.st-container|max-inline-size: 768px", "(width >= 1024px)|.st-container|max-inline-size: 1024px"]);
    expect((await cont({ base: "fixed", maxWidth: 900 })).t.slice(1)).toEqual(["(width >= 640px)|.st-container|max-inline-size: 640px", "(width >= 768px)|.st-container|max-inline-size: 768px", "(width >= 1024px)|.st-container|max-inline-size: 900px"]);
    expect((await cont({ base: "fixed", maxWidth: "sm" })).t).toHaveLength(2);
  });
  it("fluid: the cap is one declaration, any length or ref; a child's `none` lifts a cap", async () => {
    expect((await cont({ base: "fluid", maxWidth: "60rem", inset: 8 })).t).toEqual(["|.st-container|box-sizing: border-box; inline-size: 100%; margin-inline: auto; padding-inline: 8px; max-inline-size: 60rem"]);
    expect((await cont({ base: "fluid", maxWidth: "none" })).t[0]).toContain("max-inline-size: none");
    // a fixed container with `none` has the uncapped steps
    expect((await cont({ base: "fixed", maxWidth: "none" })).t.slice(-1)).toEqual(["(width >= 1024px)|.st-container|max-inline-size: 1024px"]);
  });
  it("direction, align and justify add display: flex and the flex properties after the base declarations", async () => {
    expect((await cont({ base: "fluid", direction: "row", justify: "center" })).t).toEqual(["|.st-container|box-sizing: border-box; inline-size: 100%; margin-inline: auto; display: flex; flex-direction: row; justify-content: center"]);
  });
  it("a variant overrides only what it writes; a fluid variant over a fixed container lifts the steps with `none`", async () => {
    const a = await cont({ base: "fixed", maxWidth: "md", narrow: { inset: 2 }, loose: { base: "fluid" }, tall: { base: "fixed", maxWidth: "lg" } });
    expect(a.t.slice(3)).toEqual([
      "|.st-container:where([data-st-container-variant=\"narrow\"])|padding-inline: 2px",
      "|.st-container:where([data-st-container-variant=\"loose\"])|max-inline-size: none",
      "(width >= 640px)|.st-container:where([data-st-container-variant=\"tall\"])|max-inline-size: 640px",
      "(width >= 768px)|.st-container:where([data-st-container-variant=\"tall\"])|max-inline-size: 768px",
      "(width >= 1024px)|.st-container:where([data-st-container-variant=\"tall\"])|max-inline-size: 1024px",
    ]);
  });
  it("a fluid maxWidth naming no breakpoint is an error, never `max-inline-size: lg` (S55 item 3)", async () => {
    const a = await rulesOf(mk({ container: { base: "fluid", maxWidth: "xl" } }));
    expect(errors(a.r)).toEqual(["build.structure-max-width layout.container.maxWidth"]);
    expect(a.r.messages.find((m) => m.code === "build.structure-max-width")!.problem).toContain('"xl" is not a breakpoint (declared: sm, md, lg)');
    expect(errors((await rulesOf(mk({ container: { base: "fluid", maxWidth: "2xl" } }))).r)).toEqual(["build.structure-max-width layout.container.maxWidth"]);
    for (const ok of ["md", "inherit", "max-content", "min(100%, 60rem)", "960px", "60.5ch"]) expect(errors((await rulesOf(mk({ container: { base: "fluid", maxWidth: ok } }))).r), ok).toEqual([]);
    expect(errors((await rulesOf(mk({ container: { base: "fluid", maxWidth: "none" } }))).r)).toEqual([]);
    expect(errors((await rulesOf(mk({ container: { base: "fluid", maxWidth: "60ch" } }))).r)).toEqual([]);
  });
  it("a variant that inherits fixed and writes a ref maxWidth is an error naming fluid; a maxWidth naming a breakpoint and a size is one too", async () => {
    const a = await cont({ base: "fixed", wide: { maxWidth: ref("layout.sizes.wide") } });
    expect(errors(a.r)).toEqual(["build.structure-max-width layout.container.wide.maxWidth"]);
    expect(a.r.messages.find((m) => m.code === "build.structure-max-width")!.fix).toContain("fluid");
    const b = await rulesOf(mk({ container: { base: "fixed", maxWidth: "md" } }, { layout: { ...L, sizes: { md: "30rem" }, container: { base: "fixed", maxWidth: "md" } } }));
    expect(errors(b.r)).toEqual(["build.structure-max-width layout.container.maxWidth"]);
    expect(b.r.messages.find((m) => m.code === "build.structure-max-width")!.problem).toContain("both a breakpoint and a size");
  });
});

describe("110b: child themes", () => {
  const parent = mk({ columns: { size: 4 }, stacks: { bar: { direction: "row" } } });
  it("a changed setting regenerates the rules; an unchanged one stays", async () => {
    const a = await rulesOf(parent);
    const b = await rulesOf({ extends: parent, layout: { columns: { size: 6 }, stacks: { bar: { direction: "column" } } } } as R);
    expect(errors(b.r)).toEqual([]);
    expect(b.rules.filter((x) => x.owner.path.endsWith("columns.col"))).toHaveLength(1 + 12 * 4);
    expect(text(b.rules.filter((x) => x.owner.path.endsWith("stacks.bar")))).toEqual(["|.st-stack-bar|display: flex; flex-direction: column"]);
    expect(text(a.rules.filter((x) => x.owner.path.endsWith("stacks.bar")))).toEqual(["|.st-stack-bar|display: flex; flex-direction: row"]);
  });
  it("a scoped child that adds or removes rules is an error at the setting, once per owner and direction; a value change is not", async () => {
    const island = async (child: R, p: R = parent) => {
      const t = { extends: p, ...child };
      return build(t, { adapters: [], prefix: "st", themes: [{ name: "main", theme: p }, { name: "blue", theme: t, route: "island" }] } as never, { theme: "blue" });
    };
    const msgs = (r: { messages: Message[] }) => r.messages.filter((m) => m.code === "merge.scoped-structure").map((m) => `${m.path}: ${m.problem.replace(/\(first.*$/, "")}`);
    expect(msgs(await island({ layout: { columns: { size: 6 } } }))).toEqual(["layout.columns: a scoped child adds 16 rules of layout.structures.columns.col "]);
    expect(msgs(await island({ layout: { columns: { size: 3 } } }))).toEqual(["layout.columns: a scoped child removes 8 rules of layout.structures.columns.col "]);
    expect(msgs(await island({ layout: { stacks: { more: {} } } }))).toEqual(["layout.stacks.more: a scoped child adds 1 rule of layout.structures.stacks.more "]);
    expect(msgs(await island({ layout: { stacks: { bar: null } } } as R))).toEqual(["layout.stacks.bar: a scoped child removes 1 rule of layout.structures.stacks.bar "]);
    expect(errors(await island({ layout: { stacks: { bar: { direction: "column" } }, gutters: { sm: "10px" } } }))).toEqual([]);
  });
});

describe("110b: the review's fixes", () => {
  it("join, a var fallback and a local in a setting: kept as data, or reported (never printed undefined)", async () => {
    const a = await rulesOf(mk({ stacks: { s: { gap: { join: ["calc(", { ref: "layout.spacing.md" }, " * 2)"] } }, v: { gap: { var: "--x", fallback: "4px" } } } }));
    expect(errors(a.r)).toEqual([]);
    expect(a.rules[0]!.declarations[2]!.value).toMatchObject({ kind: "derive", fn: "join" });
    expect(a.rules[1]!.declarations[2]!.value).toMatchObject({ kind: "var", name: "--x", fallback: { kind: "literal" } });
    const b = await rulesOf(mk({ stacks: { s: { gap: { local: "x" } } } }));
    expect(b.r.messages.some((m) => m.code === "value.local-place")).toBe(true);
  });
  it("two when entries of one condition: the later declaration replaces the earlier", async () => {
    const { rules } = await rulesOf(mk({ stacks: { s: { when: [{ if: { at: "md" }, gap: 4 }, { if: { at: "md" }, gap: 8 }] } } }));
    expect(text(rules)[1]).toBe("(width >= 768px)|.st-stack-s|gap: 8px");
  });
  it("a when entry's maxWidth on a fixed container is an error (a ref too); on a fluid container it is a declaration; base is no key of an entry", async () => {
    const f = await rulesOf(mk({ container: { base: "fixed", when: [{ if: { at: "lg" }, maxWidth: ref("layout.sizes.wide") }] } }));
    expect(errors(f.r)).toEqual(["build.structure-max-width layout.container.when[0].maxWidth"]);
    const g = await rulesOf(mk({ container: { base: "fluid", when: [{ if: { at: "lg" }, maxWidth: "50rem" }] } }));
    expect(errors(g.r)).toEqual([]);
    const h = await rulesOf(mk({ container: { base: "fluid", when: [{ if: { at: "lg" }, base: "fixed" }] } }));
    expect(errors(h.r)).toEqual(["shape.unknown-key layout.container.when[0].base"]);
  });
  it("the cap's wording says what is accepted; \"900.5px\" is a px width", async () => {
    const a = await rulesOf(mk({ container: { base: "fixed", maxWidth: "60rem" } }));
    expect(a.r.messages.find((m) => m.code === "build.structure-max-width")!.problem).toBe('a fixed container\'s maxWidth is a breakpoint name or a px width (900, "900px"), not "60rem"');
    expect(errors((await rulesOf(mk({ container: { base: "fixed", maxWidth: "900.5px" } }))).r)).toEqual([]);
  });
  it("a container with no base is an error naming fixed and fluid; $extensions is not a variant; only sorts after min", async () => {
    const a = await rulesOf(mk({ container: { inset: 8 } }));
    expect(a.r.messages.find((m) => m.level === "error")!.problem + (a.r.messages.find((m) => m.level === "error")!.fix ?? "")).toMatch(/fixed.*fluid|base/s);
    const b = await rulesOf(mk({ container: { base: "fluid", $extensions: { "com.x": 1 } } }));
    expect(errors(b.r)).toEqual([]);
    expect(b.rules.filter((x) => x.owner.path.endsWith("container"))).toHaveLength(1);
    const c = await rulesOf(mk({ stacks: { s: { when: [{ if: { at: { only: "md" } }, gap: 1 }, { if: { at: "md" }, gap: 2 }] } } }));
    expect(c.rules.map((x) => x.condition.at)).toEqual([undefined, { min: "md" }, { only: "md" }]);
  });
});

function ref(path: string): { ref: string } {
  return { ref: path };
}
