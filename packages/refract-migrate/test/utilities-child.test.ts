// A child theme's report is about the written child on its parent, as the build prints it: every expectation here is read from that build, not from a second migration.
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { describe, expect, it } from "vitest";
import { migrate } from "../src/index.ts";
import type { MigrateResult } from "../src/index.ts";
import { mergeChild } from "../src/merge-child.ts";
import { keepName } from "../src/passes/utilities.ts";
import { classesOf } from "./compare-css.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** What the CLI does for `extendTheme(parent, patch)`: the parent in memory, then the child over it; and the build of the written child on the written parent. */
async function child(parent: R, patch: R): Promise<{ mem: MigrateResult; r: MigrateResult; errors: string[]; classes: Set<string> }> {
  const mem = migrate(parent);
  const r = migrate(patch, { child: true, parent: mem.raw as never, parentAxes: mem.axes, parentOld: parent, below: parent });
  const wanted = r.utilityNames.old.flatMap((n) => ((k) => ("to" in k ? [k.to] : []))(keepName(`utilities-${n}`, "", r.utilityNames, r.merged!)));
  const theme = structuredClone(r.raw) as R;
  theme["extends"] = "./parent.json";
  if (wanted.length > 0) theme["utilities"] = { ...theme["utilities"], keep: [...new Set(wanted)] };
  const b = (await build(theme as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css }, json: true, file: "/virtual/child.json", load: async () => ({ theme: structuredClone(mem.raw), format: "json" }) } as never)) as unknown as { messages: { level: string; code: string; problem: string }[]; outputs: R };
  const sheet = classesOf(String(b.outputs["css"]?.["theme.css"] ?? ""), "df-");
  return { mem, r, errors: b.messages.filter((m) => m.level === "error" || m.code.startsWith("name.") || m.code === "value.utility-keep-unknown").map((m) => `${m.code} ${m.problem}`), classes: new Set(sheet.classes.keys()) };
}
/** The class each 0.1 name of the merged theme is mapped to, or null. */
const mapped = (r: MigrateResult): Map<string, string | null> => new Map(r.utilityNames.old.map((n) => [n, ((k) => ("to" in k ? k.to : null))(keepName(`utilities-${n}`, "", r.utilityNames, r.merged!))]));
const text = (r: MigrateResult): string => r.items.map((i) => `${i.what} ${i.fix} ${i.entries.join(" ")}`).join("\n");
const spacing = { base: "8px", variants: { sm: "4px" } };

function consistent(x: Awaited<ReturnType<typeof child>>): void {
  expect(x.errors).toEqual([]);
  const m = mapped(x.r);
  expect([...m].filter(([, to]) => to !== null && !x.classes.has(to))).toEqual([]);
  expect(x.r.utilityNames.mapped).toBe([...m.values()].filter((v) => v !== null).length);
  const lost = Object.values(x.r.utilityNames.lost).flat();
  expect([...m].filter(([, to]) => to === null).map(([n]) => n).sort()).toEqual([...lost].sort());
}

describe("a child's class list is about the written child", () => {
  it("a keyword property a parent's component holds is out of the child: its classes are listed as gone, with what to rename", async () => {
    const x = await child({ layout: { spacing }, components: { recipes: { flex: { row: { css: { gap: "1px" } } } } }, utilities: { spacing: { families: ["padding"] } } }, { utilities: { layout: { families: ["display"] } } });
    consistent(x);
    expect(mapped(x.r).get("display-flex")).toBeNull();
    expect(x.r.utilityNames.mapped).toBeLessThan(x.r.utilityNames.old.length);
    expect(text(x.r)).toContain("rename it in the parent");
    expect(text(x.r)).not.toMatch(/display-flex → flex\b/);
    expect(Object.keys(x.r.utilityNames.lost).join(" ")).toContain("rename it in the parent");
  });
  it("a name a parent's part holds is never reported as the utility's", async () => {
    const x = await child({ colors: { ink: "#111111" }, layout: { spacing }, components: { recipes: { text: { root: { css: { display: "block" } }, accent: { css: { gap: "1px" } } } } }, utilities: { colors: { families: ["text"] } } }, { colors: { accent: "#e8590c" } });
    consistent(x);
    expect(mapped(x.r).get("text-accent")).toBeNull();
    expect(Object.keys(x.r.utilityNames.lost).join(" ")).toContain("df-text-accent".slice(3));
    expect(mapped(x.r).get("text-ink")).toBe("text-ink");
  });
});

const light = (r: MigrateResult, v: string): boolean => r.items.some((i) => i.what.startsWith(`${v}: classes apply only where`));
describe("the OS rule of light and dark", () => {
  const theme = (values: string[] | undefined): R => ({ colors: { ink: { base: "#111111", modes: { dark: "#eeeeee", light: "#222222" } } }, ...(values !== undefined && { modes: { theme: values } }), utilities: { colors: { families: ["text"], states: ["light", "dark"] } } });
  it("light first: light: loses the rule and is listed, dark: keeps it", () => {
    const r = migrate(theme(["light", "dark"]));
    expect([light(r, "light"), light(r, "dark")]).toEqual([true, false]);
  });
  it("dark first: dark: loses the rule and is listed, light: keeps it", () => {
    const r = migrate(theme(["dark", "light"]));
    expect([light(r, "light"), light(r, "dark")]).toEqual([false, true]);
  });
  it("no modes: both classes are cut, with the reason", () => {
    const r = migrate(theme(undefined));
    expect([light(r, "light"), light(r, "dark")]).toEqual([false, false]);
    expect(Object.keys(r.utilityNames.lost).filter((w) => w.includes("has no theme mode")).length).toBe(2);
  });
});

const widths = /breakpoints: \{ sm: 576, md: 768, lg: 992, xl: 1280 \} in the parent/;
describe("a child with a fixed container", () => {
  it("over a parent that wrote no breakpoints and had none: an item with the line for the parent", async () => {
    const x = await child({ layout: { container: "fluid", spacing } }, { layout: { container: "fixed" } });
    expect(x.errors).toEqual([]);
    expect(text(x.r)).toMatch(widths);
  });
  it("over a parent with a fixed container the parent has the widths: nothing to say", async () => {
    const x = await child({ layout: { container: "fixed", spacing } }, { layout: { spacing: { base: "10px" } } });
    expect(x.errors).toEqual([]);
    expect(text(x.r)).not.toMatch(widths);
  });
  it("layout added to a parent without one gets the container 0.1 printed", async () => {
    const x = await child({ colors: { ink: "#111111" } }, { layout: { spacing: { base: "8px" } } });
    expect(x.errors).toEqual([]);
    expect((x.r.raw as R)["layout"]["container"]).toMatchObject({ base: "fixed" });
    expect(x.classes.has("container")).toBe(true);
    expect(text(x.r)).toMatch(widths);
  });
  it("a child of a parent with a layout writes no default", async () => {
    const x = await child({ layout: { spacing } }, { layout: { spacing: { base: "10px" } } });
    expect((x.r.raw as R)["layout"]["container"]).toBeUndefined();
    expect(mergeChild(x.mem.raw, x.r.raw)["layout"]).toHaveProperty("container");
  });
});

describe("what 0.1 printed and 0.2 would not without saying", () => {
  it("a keyword prints where 0.1 left the token of its name out", () => {
    const r = migrate({ layout: { sizes: { base: "100px", variants: { screen: "900px" } } }, utilities: { sizing: { families: ["w"], exclude: ["screen"], keywords: true } } });
    expect(mapped({ ...r, merged: r.raw }).get("w-screen")).toBe("w-screen");
  });
  it("an empty layout had the default container: written, with 0.1's widths", () => {
    const r = migrate({ colors: { ink: "#111111" }, layout: {} });
    expect((r.raw as R)["layout"]["container"]).toEqual({ base: "fixed" });
    expect((r.raw as R)["breakpoints"]).toEqual({ sm: 576, md: 768, lg: 992, xl: 1280 });
  });
  const part = { property: "all", duration: 200, timingFunction: "ease" };
  for (const [label, t] of [["a base key", { base: part }], ["base and variants", { base: part, variants: { fast: { property: "opacity", duration: 100 } } }], ["layers", { base: [part, { property: "opacity", duration: 100 }] }], ["none", { base: "none" }], ["keys 0.1 never read", { fade: part }], ["a variant that is a list", { base: part, variants: { slow: [part] } }]] as const)
    it(`effects.transitions with ${label} becomes animation.transitions and builds`, async () => {
      const r = migrate({ effects: { transitions: t } });
      const b = (await build(structuredClone(r.raw) as never, { prefix: "df", adapters: [] } as never, { adapters: {}, json: true } as never)) as unknown as { messages: { level: string; problem: string }[] };
      expect(b.messages.filter((m) => m.level === "error")).toEqual([]);
      expect((r.raw as R)["animation"]["transitions"]["base"]).toBeDefined();
      expect(r.items.filter((i) => i.kind === "unmigrated")).toEqual([]);
      if (label === "keys 0.1 never read") expect(text(r)).toContain("fade");
    });
});
