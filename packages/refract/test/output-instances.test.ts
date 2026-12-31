// Step 160 (M1.T6.S1): the output interface per adapter instance (ADR 0001 decision 6; ADR 0010 decisions 1, 6, 10, 11): one test per rule, with code, level, path and text asserted.
import { describe, expect, it } from "vitest";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter";
import { build } from "../src/build";
import { resolveConfig } from "../src/core/config/resolve";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const THEME: R = { format: 2, colors: { ink: "#111111" } };
const make = (name: string, print: (ctx: R) => { path: string; contents: string }[], capabilities: R = {}) =>
  defineAdapter({ name, capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers", ...capabilities } as never, print: (_m, _c, ctx) => print(ctx as never) });
const brief = (r: { messages: { level: string; code: string; path: string }[] }) => r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`);

describe("1. an instance fails alone", () => {
  it("a throwing instance and one that returns an error message write nothing; the other prints; the errors are in the result", async () => {
    const boom = make("boom", () => { throw new Error("no room"); });
    const bad = make("bad", (ctx) => (ctx.report({ code: "bad.nope", path: "colors.ink", level: "error", problem: "cannot print ink" }), [{ path: "bad.txt", contents: "x" }]));
    const fine = make("fine", () => [{ path: "fine.txt", contents: "ok" }]);
    const r = await build(THEME, { adapters: [{ use: boom }, { use: bad }, { use: fine }] } as never);
    expect(Object.keys(r.outputs)).toEqual(["fine"]);
    expect(r.outputs["fine"]).toEqual({ "fine.txt": "ok" });
    expect(brief(r)).toEqual(["adapter.failed adapters[0]", "bad.nope colors.ink"]);
    const m = r.messages.find((x) => x.code === "adapter.failed")!;
    expect(m.level).toBe("error");
    expect(m.problem).toBe("the instance boom failed: no room");
    expect(r.model).toBeDefined();
  });
  it("skip is the instance's list of known gaps (kinds and features), not a way to switch an instance off: a skipped kind leaves its tokens out", async () => {
    const colours = make("c", () => [{ path: "c.txt", contents: "c" }], { kinds: ["color"] });
    const theme = { ...THEME, layout: { spacing: { base: 4, scale: { md: 4 } } } };
    const refused = await build(theme, { adapters: [{ use: colours }] } as never);
    expect(Object.keys(refused.outputs)).toEqual([]);
    const skipped = await build(theme, { adapters: [{ use: colours, skip: ["length", "number"] }] } as never);
    expect(brief(skipped)).toEqual([]);
    expect(Object.keys(skipped.outputs)).toEqual(["c"]);
  });
});

describe("2. the capability check names every item", () => {
  it("each token outside kinds is one message with its source path and the instance; the instance fails alone", async () => {
    const colours = make("onlycolor", () => [{ path: "a.txt", contents: "a" }], { kinds: ["color"] });
    const fine = make("fine", () => [{ path: "b.txt", contents: "b" }]);
    const theme = { ...THEME, layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } } };
    const r = await build(theme, { adapters: [{ use: colours }, { use: fine }] } as never);
    const caps = r.messages.filter((m) => m.code === "adapter.capability");
    expect(caps.length).toBeGreaterThan(1);
    for (const m of caps) {
      expect(m.level).toBe("error");
      expect(m.problem).toContain("(the instance onlycolor)");
      expect(m.problem).toContain("and the adapter prints color");
      expect(m.fix).toContain("skip");
    }
    expect(new Set(caps.map((m) => m.problem)).size).toBe(caps.length);
    expect(caps.map((m) => m.path)).toEqual(["layout.spacing", "layout.spacing.scale", "layout.spacing.scale"]); // a generated token reports the seed that made it
    expect(caps.map((m) => m.problem.split(" ")[0])).toContain("layout.spacing.md");
    expect(Object.keys(r.outputs)).toEqual(["fine"]);
  });
  it("a condition kind outside conditions and a pseudo-element when pseudoElements is false: one message per rule, at the rule's source; skip accepts them", async () => {
    const theme = { ...THEME, components: { b: { parts: { root: { css: { color: "red" }, pseudo: { before: { css: { content: '""' } } }, when: [{ if: { has: { part: "label", state: "checked" } }, css: { borderColor: "red" } }] }, label: {} } } } };
    const narrow = make("narrow", () => [{ path: "n.txt", contents: "n" }], { conditions: ["state"], pseudoElements: false });
    const fine = make("fine", () => [{ path: "f.txt", contents: "f" }]);
    const r = await build(theme, { adapters: [{ use: narrow }, { use: fine }] } as never);
    const caps = r.messages.filter((m) => m.code === "adapter.capability");
    expect(caps.map((m) => [m.level, m.path])).toEqual([["error", "components.b.parts.root.when[0]"], ["error", "components.b.parts.root.pseudo.before"]]);
    expect(caps[0]!.problem).toBe("components.b.parts.root.when[0] uses a has condition, which the adapter does not print (it prints state) (the instance narrow)");
    expect(caps[1]!.problem).toContain("is a pseudo-element, which the adapter does not print");
    expect(Object.keys(r.outputs)).toEqual(["fine"]);
    const ok = await build(theme, { adapters: [{ use: narrow, skip: ["has", "pseudoElements"] }] } as never);
    expect(brief(ok)).toEqual([]);
    expect(Object.keys(ok.outputs)).toEqual(["narrow"]);
    const note = ok.messages.find((m) => m.code === "adapter.skipped")!;
    expect([note.level, note.path, note.problem]).toEqual(["note", "adapters[0]", "the instance narrow leaves out what its skip names: 2 rules (has, pseudoElements)"]);
    expect(note.sources!.map((x) => x.path)).toEqual(["components.b.parts.root.when[0]", "components.b.parts.root.pseudo.before"]);
  });
});

describe("3. one detector for printed names", () => {
  it("two tokens that print one variable are one name.clash naming both owners; the instances print nothing", async () => {
    const fine = make("fine", () => [{ path: "f.txt", contents: "f" }]);
    const r = await build({ format: 2, colors: { brandDark: "#111111", brand: { dark: "#222222" } } }, { adapters: [{ use: fine }] } as never);
    const m = r.messages.find((x) => x.code === "name.clash")!;
    expect(m.level).toBe("error");
    expect([m.path, ...(m.sources ?? []).map((x) => x.path)].sort()).toEqual(["colors.brand.dark", "colors.brandDark"]);
    expect(m.problem).toContain("print the same name");
    expect(r.outputs).toEqual({});
  });
  it("an adapter's own clash (ctx.report name.clash) fails its instance at any level, with both owners", async () => {
    const clash = make("clashy", (ctx) => (ctx.report({ code: "name.clash", path: "colors.ink", level: "warning", problem: "ink and alt print one identifier", sources: [{ path: "colors.alt" }] }), [{ path: "a.txt", contents: "a" }]));
    const r = await build(THEME, { adapters: [{ use: clash }] } as never);
    const m = r.messages.find((x) => x.code === "name.clash")!;
    expect([m.level, m.path, m.sources]).toEqual(["error", "colors.ink", [{ path: "colors.alt" }]]);
    expect(r.outputs).toEqual({});
  });
  it("two instances that print one file are a name.clash at the later instance naming the earlier; the earlier prints", async () => {
    const a = make("a", () => [{ path: "theme.css", contents: "a" }]);
    const b = make("b", () => [{ path: "theme.css", contents: "b" }]);
    const r = await build(THEME, { adapters: [{ use: a }, { use: b }] } as never);
    const m = r.messages.find((x) => x.code === "config.shared-output")!;
    expect([m.level, m.path, m.sources]).toEqual(["error", "adapters[1]", [{ path: "adapters[0]" }]]);
    expect(m.problem).toBe("the instance b and the instance a both write theme.css");
    expect(m.fix).toBe("set out on one of them, or change the adapter's file names");
    expect(Object.keys(r.outputs)).toEqual(["a"]);
  });
});

describe("4. subpaths of the first and later instances", () => {
  it("the first instance of an adapter writes at the adapter's path, a later one under its name, an `out` wins; a path adapter is named by its file", () => {
    const r = resolveConfig({ adapters: [{ use: "css" }, { use: "css", name: "dark" }, { use: "css", name: "x", out: "custom" }, { use: "json" }, { use: "./b.js" }] } as never, { dir: "/p", packageJson: { name: "app" } } as never);
    expect(r.config!.adapters.map((i) => [i.name, i.first, i.subpath])).toEqual([["css", true, ""], ["dark", false, "dark"], ["x", false, "custom"], ["json", true, ""], ["b.js", true, ""]]);
  });
  it("two instances of one adapter in a config: ctx.first and ctx.name differ, and the two never share a file", async () => {
    const seen: string[] = [];
    const css = make("css", (ctx) => (seen.push(`${ctx.name}:${ctx.first}`), [{ path: "theme.css", contents: ctx.name }]));
    const r = await build(THEME, { adapters: [{ use: css }, { use: css, name: "dark" }] } as never);
    expect(seen).toEqual(["css:true", "dark:false"]);
    expect(brief(r)).toEqual([]);
    expect(Object.keys(r.outputs)).toEqual(["css", "dark"]);
  });
});

describe("5. an adapter that is not built yet fails alone", () => {
  it("react-native and styled-components: adapter.not-yet at their instance, the plain text names the feature, the others print", async () => {
    const css = make("css", () => [{ path: "theme.css", contents: "c" }]);
    const r = await build(THEME, { adapters: [{ use: css }, "react-native", "styled-components"] } as never);
    expect(Object.keys(r.outputs)).toEqual(["css"]);
    const nots = r.messages.filter((m) => m.code === "adapter.not-yet");
    expect(nots.map((m) => [m.level, m.path])).toEqual([["error", "adapters[1]"], ["error", "adapters[2]"]]);
    expect(nots[0]!.problem).toBe("the react-native adapter is not supported yet (arrives in a later 0.2 release): the instance native writes nothing");
    expect(nots[0]!.fix).toBe("remove the instance for now");
  });
});

const ONE = (name: string, files: Record<string, string>, extra: R = {}) => make(name, () => Object.entries(files).map(([path, contents]) => ({ path, contents })), extra);

describe("fix round: the instance file check", () => {
  it("H1: targets are compared as written to disk: an instance named like another's out clashes; ctx.out has no `.` segment", async () => {
    const a = ONE("a", { "theme.css": "a" });
    const b = ONE("b", { "theme.css": "b" });
    const r = await build(THEME, { adapters: [{ use: a, out: "./dark/" }, { use: b }, { use: b, name: "dark" }] } as never);
    expect(r.messages.find((m) => m.code === "config.shared-output")!.problem).toBe("the instance dark and the instance a both write dark/theme.css");
    let out = "";
    await build(THEME, { adapters: [{ use: make("o", (ctx) => ((out = ctx.out), [])) }] } as never, { theme: undefined } as never);
    const named = await build(THEME, { out: "./refract/", adapters: [{ use: make("o", (ctx) => ((out = ctx.out), [])) }, { use: make("p", (ctx) => ((out = `${out}|${ctx.out}`), []), {}), name: "later" }] } as never);
    expect(brief(named)).toEqual([]);
    expect(out).toBe("refract|refract");
  });
  it("H2: `instances` runs some of the instances, while first, the subpath and the clash check read the whole list", async () => {
    const seen: string[] = [];
    const css = make("css", (ctx) => (seen.push(`${ctx.name}:${ctx.first}:${ctx.out}`), [{ path: "theme.css", contents: "c" }]));
    const cfg = { adapters: [{ use: css }, { use: css, name: "dark" }] } as never;
    const r = await build(THEME, cfg, { instances: ["dark"] });
    expect(seen).toEqual(["dark:false:refract/dark"]);
    expect(Object.keys(r.outputs)).toEqual(["dark"]);
    const a = ONE("a", { "x.txt": "a" });
    const b = ONE("b", { "x.txt": "b" });
    const both = await build(THEME, { adapters: [{ use: a }, { use: b }] } as never, { instances: ["b"] });
    expect(both.messages.filter((m) => m.code === "config.shared-output")).toEqual([]);
  });
  it("M1: a file that is another file's folder fails the later instance, and one instance's own file and folder fail it", async () => {
    const a = ONE("a", { "x/theme.css": "a" });
    const b = ONE("b", { x: "b" });
    const r = await build(THEME, { adapters: [{ use: a }, { use: b }] } as never);
    const m = r.messages.find((x) => x.code === "config.shared-output")!;
    expect([m.path, m.problem]).toEqual(["adapters[1]", "the instance b and the instance a x is a file of one and the folder of the other (x/theme.css)"]);
    expect(Object.keys(r.outputs)).toEqual(["a"]);
    const own = await build(THEME, { adapters: [{ use: ONE("c", { a: "1", "a/b": "2" }) }] } as never);
    expect(own.messages.find((x) => x.code === "adapter.failed")!.problem).toBe("the instance c printed a as a file and a/b inside it as a folder");
    expect(own.outputs).toEqual({});
  });
  it("M2 and L1: a failed instance owns nothing, and case alone does not tell two files apart, within one instance or across", async () => {
    const a = ONE("a", { "one.txt": "1", "two.txt": "2" });
    const b = ONE("b", { "ONE.txt": "x", "free.txt": "y" });
    const c = ONE("c", { "free.txt": "z" });
    const r = await build(THEME, { adapters: [{ use: a }, { use: b }, { use: c }] } as never);
    expect(r.messages.filter((m) => m.code === "config.shared-output").map((m) => m.path)).toEqual(["adapters[1]"]);
    expect(Object.keys(r.outputs)).toEqual(["a", "c"]);
    const same = await build(THEME, { adapters: [{ use: ONE("d", { "A.txt": "1", "a.txt": "2" }) }] } as never);
    expect(same.messages.find((x) => x.code === "adapter.failed")!.problem).toBe("the instance d printed A.txt and a.txt, which are one file on a disk that ignores case");
  });
  it("M6: the fix says what to do for the same adapter and for different ones; one object is one use whether inline or installed", async () => {
    const css = make("css", (ctx) => [{ path: ctx.first ? "later/theme.css" : "theme.css", contents: "c" }]);
    const same = await build(THEME, { adapters: [{ use: css }, { use: css, name: "later" }] } as never);
    expect(same.messages.find((m) => m.code === "config.shared-output")!.fix).toBe("give the later one a name (or an out of its own)");
    const seen: string[] = [];
    const probe = make("css", (ctx) => (seen.push(`${ctx.name}:${ctx.first}`), []));
    await build(THEME, { adapters: [{ use: probe }, { use: "css", name: "dark" }] } as never, { adapters: { css: probe } });
    expect(seen).toEqual(["css:true", "dark:false"]);
  });
});

describe("fix round: capabilities and skip", () => {
  const COMP = { ...THEME, components: { b: { parts: { root: { css: { color: "red" }, pseudo: { before: { css: { content: '""' }, when: [{ if: { state: "hover" }, css: { opacity: 1 } }] } } } } } } };
  it("M3 and L5: every condition key of a rule is checked; a pseudo part is one message", async () => {
    const theme = { ...COMP, containers: { card: { type: "size", sizes: { sm: 320 } } }, components: { b: { parts: { root: { container: "card", css: { color: "red", height: 4 }, when: [{ if: { container: { card: "sm" } }, css: { color: "blue" } }, { if: { env: "print" }, css: { color: "black" } }, { if: { aria: { current: "page" } }, css: { color: "gray" } }], pseudo: { before: { css: { content: '""' }, when: [{ if: { state: "hover" }, css: { opacity: 1 } }] } } } } } } };
    const only = make("s", () => [], { conditions: ["state"], pseudoElements: false });
    const r = await build(theme, { adapters: [{ use: only }] } as never);
    const caps = r.messages.filter((m) => m.code === "adapter.capability");
    expect(caps.map((m) => m.problem.replace(/ \(it prints.*/, "").replace(/ \(the instance s\)$/, ""))).toEqual([
      "components.b.parts.root.when[0] uses a container condition, which the adapter does not print",
      "components.b.parts.root.when[1] uses a env condition, which the adapter does not print",
      "components.b.parts.root.when[2] uses a aria condition, which the adapter does not print",
      "components.b.parts.root.pseudo.before is a pseudo-element, which the adapter does not print",
    ]);
  });
  it("M4: rules: false gives one message per owner; skip rules leaves them out", async () => {
    const theme = { ...COMP, globals: { elements: { a: { css: { color: "red" } } } } };
    const bare = make("bare", () => [], { rules: false });
    const r = await build(theme, { adapters: [{ use: bare }] } as never);
    expect(r.messages.filter((m) => m.code === "adapter.capability").map((m) => m.path)).toEqual(["components.b", "globals.elements.a"]);
    const ok = await build(theme, { adapters: [{ use: bare, skip: ["rules"] }] } as never);
    expect(brief(ok)).toEqual([]);
  });
  it("M5: skip drops the rules from the adapter's view; an unknown entry is an error with the nearest name", async () => {
    let n = -1;
    const counting = defineAdapter({ name: "p", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers", conditions: ["state"] } as never, print: (m) => ((n = m.rules.filter((r) => r.condition.pseudo !== undefined).length), []) });
    await build(COMP, { adapters: [{ use: counting }] } as never);
    const before = n;
    expect(before).toBeGreaterThan(0);
    await build(COMP, { adapters: [{ use: counting, skip: ["pseudoElements"] }] } as never);
    expect(n).toBe(0);
    const typo = await build(COMP, { adapters: [{ use: counting, skip: ["gradiant", "hass"] }] } as never);
    const bad = typo.messages.filter((m) => m.code === "adapter.skip-unknown");
    expect(bad.map((m) => [m.level, m.path, m.fix!.split("?")[0]])).toEqual([["error", "adapters[0].skip", 'did you mean "gradient"'], ["error", "adapters[0].skip", 'did you mean "has"']]);
    expect(typo.outputs).toEqual({});
  });
  it("L2: a later instance's ctx.out is its subfolder", async () => {
    const outs: string[] = [];
    const a = make("a", (ctx) => (outs.push(ctx.out as string), []));
    await build(THEME, { adapters: [{ use: a }, { use: a, name: "second" }] } as never);
    expect(outs).toEqual(["refract", "refract/second"]);
  });
});
