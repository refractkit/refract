// Step 253a (Q1381): the first-error fixes of the 249 second-hour recount, findings 5 (the md: prefix), 3 (two group- words) and 7 (outline words, in apply-outline-words.test.ts);
// 4 and 6 (token-mode-adds on a group) are in tokens-group-modes.test.ts, and 8 (var() in a media query) in cli/first-errors-253.test.ts.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const FOUND: R = { format: 2, colors: { brand: { 500: "#3366ff" } }, typography: { fontSize: { lg: "1.25rem", xl: "1.5rem" } }, layout: { spacing: { md: 16, lg: 24 } } };
const run = (theme: R) => build({ ...FOUND, ...theme } as never, NONE);
const errors = async (theme: R) => (await run(theme)).messages.filter((m) => m.level === "error").map((m) => ({ code: m.code, path: m.path, problem: m.problem, fix: m.fix }));

describe("5: the md: prefix reads the implied standard set as at does", () => {
  it("md:text-xl builds on a theme that declares no breakpoints, and implies the standard set", async () => {
    const r = await run({ components: { title: { apply: "text-lg md:text-xl" } } });
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(r.model!.context.breakpoints.map((b) => [b.name, b.px])).toEqual([["sm", 640], ["md", 768], ["lg", 1024], ["xl", 1280], ["2xl", 1536]]);
    const note = r.messages.find((m) => m.code === "build.implied")!;
    expect(note.problem).toBe("implied: breakpoints: standard set (sm 640, md 768, lg 1024, xl 1280, 2xl 1536)");
    expect(note.sources).toEqual([{ path: "components.title.apply" }]);
  });
  it("it prints the same rule as at: { md } on the same theme", async () => {
    const prefix = await run({ components: { title: { apply: "md:text-xl" } } });
    const at = await run({ components: { title: { at: { md: { css: { fontSize: { ref: "typography.fontSize.xl" } } } } } } });
    const at768 = (r: Awaited<ReturnType<typeof run>>) => r.model!.rules.filter((x) => x.condition.at !== undefined).map((x) => [x.condition.at, x.declarations.map((d) => d.property)]);
    expect(at768(prefix)).toEqual(at768(at));
    expect(at768(prefix)).toHaveLength(1);
  });
  it("every standard name as a prefix, and max-md: and a range", async () => {
    expect(await errors({ components: { title: { apply: "sm:text-lg md:text-lg lg:text-lg xl:text-xl 2xl:text-xl max-md:text-lg md:max-lg:text-xl" } } })).toEqual([]);
  });
  it("the same prefixes on a parts entry, a state, a when entry and an axis value", async () => {
    const r = await run({ components: { card: { parts: { root: { apply: "md:p-md", states: { hover: { apply: "lg:p-lg" } }, when: [{ if: { state: "focus" }, apply: "xl:p-md" }] } }, axes: { size: { big: { apply: "md:p-lg" } } } } } });
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(r.model!.context.breakpoints.map((b) => b.name)).toEqual(["sm", "md", "lg", "xl", "2xl"]);
  });
  it("a theme that declares its breakpoints keeps its own set: md: is then an error when md is not one", async () => {
    const e = await errors({ breakpoints: { tablet: 700 }, components: { title: { apply: "md:text-xl" } } });
    expect(e).toHaveLength(1);
    expect(e[0]!.code).toBe("value.unknown-utility");
    expect(e[0]!.problem).toBe('md:text-xl: "md" is not a state, breakpoint, container, mode value or environment');
  });
  it("a declared md still reads, as before", async () => {
    expect(await errors({ breakpoints: { md: 800 }, components: { title: { apply: "md:text-xl" } } })).toEqual([]);
  });
  it("a name that is not in the standard set implies nothing", async () => {
    const e = await errors({ components: { title: { apply: "tablet:text-xl" } } });
    expect(e.map((x) => x.code)).toEqual(["value.unknown-utility"]);
  });
});

describe("a bare prefix that is a mode value, an on/off mode, a token table's value or an alias, with no breakpoints declared (S6, Q1385)", () => {
  const p = (extra: R) => errors({ components: { b: { apply: "md:p-md" } }, ...extra });
  it("a value of a values mode: the prefix is a breakpoint and a mode value; write size=md", async () => {
    expect(await p({ modes: { size: ["sm", "md", "lg"] } })).toEqual([{ code: "value.unknown-utility", path: "components.b.apply", problem: 'md:p-md: "md" is a breakpoint and a value of the mode size', fix: "for the width, write it in the `at` group or as `min-[768px]:`; for the mode, write \"size=md:\"" }]);
  });
  it("an on/off mode named like a breakpoint", async () => {
    const e = await errors({ modes: { xl: [true] }, components: { b: { apply: "xl:p-md" } } });
    expect(e.map((x) => [x.problem, x.fix])).toEqual([['xl:p-md: "xl" is a breakpoint and the on/off mode xl', "rename one"]]);
  });
  it("a value a token's table implies", async () => {
    const e = await p({ layout: { spacing: { base: 16, modes: { density: { md: 12 } } } } });
    expect(e.map((x) => [x.problem, x.fix])).toEqual([['md:p-md: "md" is a breakpoint and a value of the mode density', 'for the width, write it in the `at` group or as `min-[768px]:`; for the mode, write "density=md:"']]);
  });
  it("an alias named md: the clash, and the prefix is a state and a breakpoint", async () => {
    const e = await p({ states: { md: [{ data: "md" }] } });
    expect(e.map((x) => [x.code, x.problem])).toEqual([
      ["value.unknown-utility", 'md:p-md: "md" is a state and a breakpoint'],
      ["name.clash", 'the alias "md" is also the breakpoint "md": breakpoint, container, alias, state, env and mode-value names share one namespace'],
    ]);
  });
  it("write the mode as size=md: and it builds", async () => {
    expect(await errors({ modes: { size: ["sm", "md", "lg"] }, components: { b: { apply: "size=md:p-md" } } })).toEqual([]);
  });
});

describe("3: two group- words on one utility print the whole entry", () => {
  const apply = "group-hover:text-brand-500 group-focus-within:text-brand-500";
  it("both words are told the entry with state: { any: [...] }", async () => {
    const e = await errors({ components: { card: { parts: { root: {}, title: { apply } } } } });
    const fix = 'write when: [{ if: { within: { part: "root", state: { any: ["hover","focusWithin"] } } }, apply: "text-brand-500" }]';
    expect(e).toEqual([
      { code: "value.unknown-utility", path: "components.card.parts.title.apply", problem: 'group-hover:text-brand-500: "group-hover" reads another element', fix },
      { code: "value.unknown-utility", path: "components.card.parts.title.apply", problem: 'group-focus-within:text-brand-500: "group-focus-within" reads another element', fix },
    ]);
  });
  it("the entry it prints builds", async () => {
    const e = await errors({ components: { card: { parts: { root: {}, title: { when: [{ if: { within: { part: "root", state: { any: ["hover","focusWithin"] } } }, apply: "text-brand-500" }] } } } } });
    expect(e).toEqual([]);
  });
  it("a bad prefix on another word keeps its own fix (S9)", async () => {
    const e = await errors({ components: { card: { parts: { root: {}, title: { apply: "hovr:text-brand-500 group-hover:text-brand-500 group-focus-within:text-brand-500" } } } } });
    expect(e[0]!.fix).toBe('did you mean "hover"?');
    expect(e[1]!.fix).toContain('write when: [{ if: { within: { part: "root", state: { any: ["hover","focusWithin"] } } }');
  });
  it("one group- word alone keeps the one-state message", async () => {
    const e = await errors({ components: { card: { parts: { root: {}, title: { apply: "group-hover:text-brand-500" } } } } });
    expect(e.map((x) => x.fix)).toEqual(["write a when entry with a within read (when: [{ if: { within: { part: …, state: … } }, apply: … }])"]);
  });
  it("two group- words on two different utilities keep the one-state message each", async () => {
    const e = await errors({ components: { card: { parts: { root: {}, title: { apply: "group-hover:text-brand-500 group-focus-within:underline" } } } } });
    expect(e.map((x) => x.fix)).toEqual(Array(2).fill("write a when entry with a within read (when: [{ if: { within: { part: …, state: … } }, apply: … }])"));
  });
});
