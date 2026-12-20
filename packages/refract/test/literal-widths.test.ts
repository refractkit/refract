// M1.T6.S28 (step 183): a literal width beside the breakpoint names (ADR 0002 decision 13, "Literal widths", Q1016, Q423).
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import { conditionKey, parseIf } from "../src/core/model/condition";
import { isWidth, widthPx } from "../src/core/grammar/width";
import { canonBound, maxKeyBound } from "../src/core/grammar/width-key";
import { boundPx } from "../src/core/model/bound-px";
import { rangePx } from "../src/core/model/range-px";
import { cutCondition } from "../src/core/model/components";
import { contexts, resolve } from "../src/core/query/resolve";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const msgs = async (theme: R) => (await build(theme as never, { prefix: "df" } as never)).messages;
const errors = async (theme: R): Promise<string[]> => (await msgs(theme)).filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}: ${m.problem} | ${m.fix ?? ""}`);
const base: R = { format: 2, breakpoints: { md: 768, lg: 1024 } };
const comp = (c: R): R => ({ ...base, components: { b: { css: { padding: "1px" }, ...c } } });

describe("the width helpers", () => {
  it("reads px, rem and em, rem and em at 16px", () => {
    expect(widthPx("700px")).toBe(700);
    expect(widthPx("40rem")).toBe(640);
    expect(widthPx("0.5em")).toBe(8);
    expect(widthPx(".5rem")).toBe(8);
    expect(widthPx("md")).toBeUndefined();
    expect(widthPx("700")).toBeUndefined();
    expect(isWidth("700px")).toBe(true);
    expect(isWidth("700")).toBe(false);
    expect(maxKeyBound("max-[700px]")).toBe("700px");
    expect(maxKeyBound("max-[43.75rem]")).toBe("700px");
    expect(maxKeyBound("max-md")).toBe("md");
    expect(maxKeyBound("md")).toBeUndefined();
    expect(canonBound("40rem")).toBe("640px");
    expect(canonBound("700.0px")).toBe("700px");
    expect(canonBound("md")).toBe("md");
  });
  it("boundPx and rangePx read a name or a px width", () => {
    const c = { breakpoints: [{ name: "md", px: 768 }, { name: "lg", px: 1024 }] } as never;
    expect(boundPx("700px", c)).toBe(700);
    expect(boundPx("md", c)).toBe(768);
    expect(boundPx("nope", c)).toBeUndefined();
    expect(rangePx({ min: "md", max: "900px" }, c)).toEqual([768, 900]);
    expect(rangePx({ max: "700px" }, c)).toEqual([0, 700]);
    expect(rangePx({ only: "md" }, c)).toEqual([768, 1024]);
    expect(rangePx({ min: "nope" }, c)).toBeUndefined();
  });
  it("gives at: 700px, at: { min: 700px } and the same width in rem or with a trailing zero one key", () => {
    expect(conditionKey(parseIf({ at: "40rem" } as never))).toBe(conditionKey(parseIf({ at: "640px" } as never)));
    expect(conditionKey(parseIf({ at: { max: "43.75rem" } } as never))).toBe(conditionKey(parseIf({ at: { max: "700.0px" } } as never)));
    expect(conditionKey(parseIf({ at: "700px" } as never))).toBe(conditionKey({ at: { min: "700px" } }));
  });
});

describe("what builds", () => {
  it("accepts a literal in the at group, in a range and as a pair with a name", async () => {
    expect(await errors(comp({ at: { "700px": { css: { padding: "2px" } } } }))).toEqual([]);
    expect(await errors(comp({ when: [{ if: { at: { max: "700px" } }, css: { padding: "2px" } }] }))).toEqual([]);
    expect(await errors(comp({ when: [{ if: { at: { min: "md", max: "900px" } }, css: { padding: "2px" } }] }))).toEqual([]);
    expect(await errors(comp({ at: { "40rem": { css: { padding: "2px" } } } }))).toEqual([]);
  });
  it("max-[700px] is when at max 700px: the same condition, so both is the duplicate error", async () => {
    expect(await errors(comp({ at: { "max-[700px]": { css: { padding: "2px" } } } }))).toEqual([]);
    const both = await errors(comp({ at: { "max-[700px]": { css: { padding: "2px" } } }, when: [{ if: { at: { max: "700px" } }, css: { padding: "3px" } }] }));
    expect(both.some((e) => e.startsWith("condition.duplicate"))).toBe(true);
  });
  it("40rem and 640px are one condition: written twice, the duplicate error", async () => {
    const both = await errors(comp({ at: { "40rem": { css: { padding: "2px" } }, "640px": { css: { padding: "3px" } } } }));
    expect(both.some((e) => e.startsWith("condition.duplicate"))).toBe(true);
  });
  it('"max-md" as an at key is when at max md', async () => {
    expect(await errors(comp({ at: { "max-md": { css: { padding: "2px" } } } }))).toEqual([]);
    const both = await errors(comp({ at: { "max-md": { css: { padding: "2px" } } }, when: [{ if: { at: { max: "md" } }, css: { padding: "3px" } }] }));
    expect(both.some((e) => e.startsWith("condition.duplicate"))).toBe(true);
    const unknown = (await errors(comp({ at: { "max-wide": { css: { padding: "2px" } } } }))).join("\n");
    expect(unknown).toContain("wide");
  });
  it("only-md and min-md stay errors pointing at when", async () => {
    expect((await errors(comp({ at: { "only-md": { css: { padding: "2px" } } } }))).join("\n")).toContain("a minimum");
  });
  it("a child replaces the parent's max-[700px] written as max-[43.75rem]", async () => {
    const parent = comp({ at: { "max-[700px]": { css: { padding: "2px" } } } });
    const child = { extends: parent, components: { b: { at: { "max-[43.75rem]": { css: { padding: "9px" } } } } } };
    const r = await build(child as never, { prefix: "df" } as never);
    expect(r.messages.filter((m) => m.level === "error").map((m) => m.code)).toEqual([]);
    const rules = r.model!.rules.filter((x) => x.condition.at?.max === "700px");
    expect(rules).toHaveLength(1);
  });
});

describe("errors and the note", () => {
  it("a unitless number is an error with the px fix", async () => {
    const e = (await errors(comp({ at: { "700": { css: { padding: "2px" } } } }))).join("\n");
    expect(e).toContain('write "700px"');
  });
  it("an unknown name is an error naming the breakpoints", async () => {
    const e = (await errors(comp({ at: { "wide-ish": { css: { padding: "2px" } } } }))).join("\n");
    expect(e).toContain("md, lg");
  });
  it("a rem literal equal to a breakpoint is the same note", async () => {
    const notes = (await msgs(comp({ at: { "48rem": { css: { padding: "2px" } } } }))).filter((m) => m.code === "condition.literal-width-is-breakpoint");
    expect(notes).toHaveLength(1);
    expect(notes[0]!.fix).toBe('write "md"');
  });
  it("a literal equal to a breakpoint builds, with one note naming it", async () => {
    const theme = comp({ at: { "768px": { css: { padding: "2px" } } } });
    expect(await errors(theme)).toEqual([]);
    const notes = (await msgs(theme)).filter((m) => m.code === "condition.literal-width-is-breakpoint");
    expect(notes).toHaveLength(1);
    expect(notes[0]!.level).toBe("note");
    expect(notes[0]!.problem).toContain('"md"');
    expect(notes[0]!.fix).toContain('"md"');
  });
  it("a degenerate range is an error: min not below max, names and literals; max 0", async () => {
    const e = async (c: R) => (await errors(comp(c))).join("\n");
    expect(await e({ when: [{ if: { at: { min: "900px", max: "700px" } }, css: { padding: "2px" } }] })).toContain("condition.range-empty");
    expect(await e({ when: [{ if: { at: { min: "lg", max: "md" } }, css: { padding: "2px" } }] })).toContain("condition.range-empty");
    expect(await e({ at: { "max-[0px]": { css: { padding: "2px" } } } })).toContain("condition.range-empty");
  });
  it('a "0px" min is a note that it holds everywhere', async () => {
    const theme = comp({ at: { "0px": { css: { padding: "2px" } } } });
    expect(await errors(theme)).toEqual([]);
    expect((await msgs(theme)).filter((m) => m.code === "condition.literal-width-zero")).toHaveLength(1);
  });
  it("a breakpoint named like a width is an error", async () => {
    const e = (await errors({ format: 2, breakpoints: { "40em": 640 } })).join("\n");
    expect(e).toContain("shaped like a width");
  });
  it("a width in a token's when or at is an error naming the breakpoint form", async () => {
    const fix = "declare it: breakpoints: { tablet: 700 }, then at: { tablet: … }";
    const w = await errors({ ...base, layout: { gutters: { base: 16, when: [{ if: { at: "700px" }, value: 24 }] } } });
    expect(w.join("\n")).toContain(fix);
    const k = await errors({ ...base, layout: { gutters: { base: 16, at: { "700px": 24 } } } });
    expect(k.join("\n")).toContain(fix);
  });
  it("a unit that is not a width has a fix naming the width form", async () => {
    for (const bad of ["50vw", "700PX"]) {
      const e = (await errors(comp({ at: { [bad]: { css: { padding: "2px" } } } }))).join("\n");
      expect(e).toContain('"700px"');
      expect(e).not.toContain("add it: breakpoints");
    }
  });
  it("only takes a breakpoint name", async () => {
    const e = (await errors(comp({ when: [{ if: { at: { only: "700px" } }, css: { padding: "2px" } }] }))).join("\n");
    expect(e).toContain("only takes a breakpoint name");
  });
  it("a container size stays a name", async () => {
    const theme: R = { ...base, containers: { card: { sizes: { sm: 280, md: 440 } } }, components: { b: { css: { padding: "1px" }, at: { "@card/700px": { css: { padding: "2px" } } } } } };
    const e = await errors(theme);
    expect(e).toHaveLength(1);
    expect(e[0]).toContain('"@card/700px" is a width; a container\'s at key is a size name');
    expect(e[0]).toContain("declare the width as a size in the container's sizes");
  });
});

describe("the query API and responsive axes read a literal", () => {
  it('resolve at width 800 reads the "700px" block, and contexts() lists 700', async () => {
    const r = await build(comp({ at: { "700px": { css: { padding: "2px" } } } }) as never, { prefix: "df" } as never);
    const m = r.model!;
    const pad = (w: number) => resolve(m, "b.root", { width: w }).find((d) => d.property === "paddingTop")?.value;
    expect(JSON.stringify(pad(800))).toContain('"value":2');
    expect(JSON.stringify(pad(600))).toContain('"value":1');
    expect(contexts(m, "b.root").map((c) => c.width)).toContain(700);
  });
  it('a $responsive axis value with at: { "900px" } applies from 900px, not from the breakpoint', async () => {
    const theme = { ...base, components: { b: { css: { padding: "1px" }, axes: { size: { $responsive: true, sm: { css: { color: "red" }, at: { "900px": { css: { fontSize: "30px" } } } } } } } } };
    const r = await build(theme as never, { prefix: "df" } as never);
    expect(r.messages.filter((x) => x.level === "error")).toEqual([]);
    const m = r.model!;
    const size = (w: number) => resolve(m, "b.root", { width: w, axes: { "size-md": "sm" } } as never).find((d) => d.property === "fontSize");
    expect(size(800)).toBeUndefined();
    expect(size(950)).toBeDefined();
    expect(m.rules.some((x) => x.condition.axis?.["size-md"] !== undefined && x.condition.at?.min === "768px")).toBe(false);
  });
});

describe("composition", () => {
  const ctx = { breakpoints: [{ name: "md", px: 768 }, { name: "lg", px: 1024 }], containers: [], rootSize: 16, axes: {} } as never;
  it("cutRange keeps the tighter bound of a name and a literal, written as the literal", () => {
    expect(cutCondition({ at: { min: "md" } }, { at: { min: "900px" } }, ctx, "b")).toEqual({ at: { min: "900px" } });
    expect(cutCondition({ at: { min: "900px" } }, { at: { min: "md" } }, ctx, "b")).toEqual({ at: { min: "900px" } });
    expect(cutCondition({ at: { min: "md" } }, { at: { max: "900px" } }, ctx, "b")).toEqual({ at: { min: "md", max: "900px" } });
    expect(cutCondition({ at: { min: "900px" } }, { at: { max: "800px" } }, ctx, "b")).toBe("drop");
  });
});

describe("apply", () => {
  it("min-[900px]:max-[700px]: is an empty range", async () => {
    const e = await errors({ ...base, layout: { spacing: { base: 4, scale: { md: 4 } } }, components: { b: { apply: "min-[900px]:max-[700px]:px-md" } } });
    expect(e.join("\n")).toContain("condition.range-empty");
  });
  it("the note inside apply says md: and max-md:", async () => {
    const t = { ...base, layout: { spacing: { base: 4, scale: { md: 4 } } }, components: { b: { apply: "min-[768px]:px-md max-[768px]:px-md" } } };
    const fixes = (await msgs(t)).filter((m) => m.code === "condition.literal-width-is-breakpoint").map((m) => m.fix);
    expect(fixes.sort()).toEqual(["write max-md:", "write md:"]);
  });
  it("min-[wide]: is an error at the apply", async () => {
    const e = await errors({ ...base, layout: { spacing: { base: 4, scale: { md: 4 } } }, components: { b: { apply: "min-[wide]:px-md" } } });
    expect(e.join("\n")).toContain("min-[wide]");
  });
});
