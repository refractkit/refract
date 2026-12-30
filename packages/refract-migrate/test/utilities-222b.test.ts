// Step 222b (R-IN-8, convert or list): `keep` names, per-family `include`, the report's shape for a theme with utilities. The 0.1 class names the catalogue test feeds come from the 0.1 dist (`fixtures/0.1/utilities-0.1.json`);
// these cases are the small ones the report shape and the narrowing rules need.
import { describe, expect, it } from "vitest";
import { migrate } from "../src/index.ts";
import { withConfigKeys } from "../src/config.ts";
import { keepName } from "../src/passes/utilities.ts";
import type { ReportItem } from "../src/types.ts";

type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const T: Dict = {
  breakpoints: { md: 768 },
  containers: { card: { sizes: { sm: 320 } } },
  colors: { ink: "#111111", muted: "#999999", chart: "#00aa88" },
  layout: { spacing: { base: "8px", sm: "4px" } },
  utilities: { spacing: { states: ["hover", "peer-focus"], breakpoints: true, containers: true }, colors: { states: ["hover"] }, layout: true },
};

describe("a theme with utilities leads with the count (R-IN-8)", () => {
  const r = migrate(T);
  it("the headline says how many 0.1 classes have a 0.2 class and what the markup needs, and the report starts with it", () => {
    expect(r.headline).toMatch(/^\d+ of \d+ 0\.1 utility classes have a 0\.2 class in the migrated theme \(\d+ have none, listed with why\)/);
    expect(r.headline).toContain("utilities.keep");
    expect(r.headline).toContain("migrate-classes.json");
    expect(r.report.split("\n")[2]).toBe(r.headline);
    // spacing: (p, m, ..) one scale of three tokens (base, sm, none) -> counted by the table
    expect(r.utilityNames.old.length).toBeGreaterThan(100);
  });
  it("a theme with no utilities has none", () => {
    expect(migrate({ colors: { ink: "#111111" } }).headline).toBeUndefined();
  });
  it("a cut state is one dropped item with its 0.1 names, not one per category", () => {
    const peer = r.items.filter((i) => i.kind === "dropped" && i.what.includes("peer-focus"));
    expect(peer).toHaveLength(1);
    expect(peer[0]!.entries).toEqual(["spacing: <was>-utilities-peer-focus-<family>-<value>"]);
  });
  it("the naming rule is one item with the rule and each category's exceptions, and a state rename is one done line", () => {
    const rule = r.items.filter((i) => i.what.includes("named another way"));
    expect(rule).toHaveLength(1);
    expect(rule[0]!.entries.filter((e) => e.startsWith("spacing: ") || e.startsWith("colors: "))).toHaveLength(2);
    // "Fix: none" lines are done, not decisions
    expect(r.report.split("\n## Decisions to make")[1]!.split("\n## ")[0]).not.toContain("Fix: none");
  });
});

describe("the container form and the tones (finding 7)", () => {
  const r = migrate(T);
  const k = (n: string) => keepName(n, "df", r.utilityNames, r.raw);
  it("the container form is the catalogue's @card/sm:, a peer state is never rewritten, a tone 0.2 does not write is listed", () => {
    expect(k("df-utilities-cq-card-sm-padding-sm")).toEqual({ to: "@card/sm:p-sm" });
    expect(k("df-utilities-md-hover-padding-sm")).toEqual({ to: "md:hover:p-sm" });
    expect(k("df-utilities-peer-focus-padding-sm")).toHaveProperty("why");
    expect(k("df-utilities-background-ink")).toEqual({ to: "bg-ink" });
    expect(k("df-utilities-background-ink-lighter")).toHaveProperty("why");
    expect(k("df-utilities-flex-1")).toEqual({ to: "flex-1" });
    expect(k("df-utilities-flex-wrap")).toEqual({ to: "flex-wrap" });
    expect(k("df-utilities-flex-grow")).toEqual({ to: "grow" });
  });
  it("the Dropped section does not say nothing reads the tones when the colour classes did, and utilities.colors lists the lost classes", () => {
    const lost = r.items.find((i) => i.kind === "dropped" && i.path === "utilities.colors");
    expect(lost?.entries).toContain("<was>-utilities-background-ink-lighter");
    expect(r.report).toContain("only 0.1's colour utility classes did");
  });
  it("keep is told in counts, with the names that have no class listed once by reason", () => {
    const items: ReportItem[] = [];
    const out = withConfigKeys(r.raw, { keep: ["df-utilities-padding-sm", "df-utilities-peer-focus-padding-sm", "df-utilities-background-ink-lighter", "df-utilities-md-hover-padding-sm"] }, items, "t.ts", "df", r.utilityNames);
    expect((out["utilities"] as Dict)["keep"]).toEqual(["p-sm", "md:hover:p-sm"]);
    const summary = items.find((i) => i.kind === "utility" && i.path === "utilities.keep")!;
    expect(summary.what).toContain("2 distinct names written");
    expect(summary.what).toContain("2 listed");
    expect(summary.entries).toEqual([]);
    const gone = items.find((i) => i.kind === "dropped" && i.path === "utilities.keep")!;
    expect(gone.entries).toHaveLength(2);
    expect(gone.entries.join("\n")).toContain("peer");
  });
});

describe("a family's include never narrows another category's classes (finding 8)", () => {
  it("text narrowed to ink while background is not: the superset is written and the extra classes are listed", () => {
    const r = migrate({ colors: { ink: "#111111", muted: "#999999", chart: "#00aa88" }, utilities: { colors: { families: { background: true, text: { include: ["ink"] } } } } });
    expect((r.raw["utilities"] as Dict)["colors"]).toEqual({ include: { properties: ["bg", "text"] } });
    const extra = r.items.find((i) => i.what.includes("0.2 makes classes beyond"))!;
    expect(extra.entries).toEqual(["text: 0.1 made only ink; 0.2 also makes every other token of the scale"]);
  });
  it("two categories that share one 0.2 family with different includes write the union, and exclude is written only when every row has it", () => {
    const r = migrate({ colors: { ink: "#111111", muted: "#999999", chart: "#00aa88" }, layout: { spacing: { base: "8px" } }, utilities: { colors: { include: ["ink"], exclude: ["chart"] }, typography: { families: ["text-align"] } } });
    expect((r.raw["utilities"] as Dict)["colors"]).toEqual({ include: { properties: ["bg", "text", "border"], tokens: ["ink"] }, exclude: ["chart"] });
  });
});

describe("naming, content and the count (222b, round 2)", () => {
  const r = migrate(T);
  it("a target with its own naming lists every keep name with that reason, never 'not a 0.1 class'", () => {
    const items: ReportItem[] = [];
    const out = withConfigKeys(r.raw, { keep: ["df-utilities-padding-sm", "u-bg-ink"], customNaming: true }, items, "t.ts", "df", r.utilityNames);
    expect((out["utilities"] as Dict)["keep"]).toBeUndefined();
    const gone = items.find((i) => i.kind === "dropped" && i.path === "utilities.keep")!;
    expect(gone.entries.join("\n")).toContain("naming");
    expect(gone.entries.join("\n")).not.toContain("not a class of 0.1");
  });
  it("a target that had content gets one item: keep without a scan is an allow-list", () => {
    const items: ReportItem[] = [];
    withConfigKeys(r.raw, { keep: ["df-utilities-padding-sm"], content: true }, items, "t.ts", "df", r.utilityNames);
    expect(items.filter((i) => i.kind === "utility" && i.path === "utilities.keep" && i.what.includes("allow-list"))).toHaveLength(1);
  });
  it("sizing include on { base, variants } sizes is read: a name that is no token is listed", () => {
    const x = migrate({ layout: { spacing: { base: "8px" }, sizes: { base: "10px", variants: { sm: "5px", wide: "50px" } } }, utilities: { sizing: { include: ["sm", "nope"], families: ["w"] } } });
    expect((x.raw["utilities"] as Dict)["sizing"]["include"]["tokens"]).toEqual({ sizes: ["sm"] });
    expect(x.items.some((i) => i.entries.some((e) => e.includes("include names nope")))).toBe(true);
  });
  it("the headline says 'about' only when the count is an estimate (a palette with its own tones)", () => {
    expect(migrate({ colors: { ink: "#111111" }, utilities: { colors: true } }).headline).not.toContain("about");
    expect(migrate({ colors: { brand: { ladder: "#4c6ef5", light: "#fff" } }, utilities: { colors: true } }).headline).toContain("about");
  });
  it("a camelCase token has one rename entry in the naming rule", () => {
    const x = migrate({ colors: { brandPrimary: "#4c6ef5" }, utilities: { colors: true } });
    expect(x.items.find((i) => i.what.includes("named another way"))!.entries.filter((e) => e.includes("brandPrimary"))).toEqual(["token brandPrimary: brandprimary in 0.1's class names → brand-primary in 0.2's"]);
  });
});
