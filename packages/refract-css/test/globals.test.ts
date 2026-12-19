// Step 149 (M1.T5.S9): globals.elements lowered to rules and printed by printGlobalRule (ADR 0004 decision 9; ADR 0002 decision 13).
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import type { Rule } from "@theme-registry/refract/adapter";
import { printGlobalRule, printPartRule, type PrintedSelector } from "../src/selectors.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const built = async (globals: R, config: R = {}, extra: R = {}) => {
  const r = await build({ format: 2, colors: { link: "#2563eb", muted: "#6b7280" }, ...extra, globals } as never, { adapters: [], ...config } as never);
  return r;
};
const globalRules = (rules: readonly Rule[]): Rule[] => rules.filter((x) => x.owner.kind === "global");
const printAll = (r: Awaited<ReturnType<typeof built>>, prefix: string): string[] =>
  globalRules(r.model!.rules).flatMap((x) => (printGlobalRule(x, r.model!.context, prefix) ?? []).map((p: PrintedSelector) => `${p.wrappers.join(" > ")}|${p.selector}`.replace(/^\|/, "")));
const errors = (r: Awaited<ReturnType<typeof built>>) => r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`);
const codes = (r: Awaited<ReturnType<typeof built>>, level = "error") => r.messages.filter((m) => m.level === level).map((m) => m.code);

const link = {
  elements: {
    a: {
      name: "link",
      axes: { kind: { default: {}, subtle: { css: { textDecoration: "none" } } } },
      css: { textDecoration: "underline" },
    },
  },
};

describe("axes of an element (acceptance 1)", () => {
  it("the second value prints its attribute, the default form is absent-or-equal, with the default prefix and with none", async () => {
    const r = await built(link);
    expect(errors(r)).toEqual([]);
    expect(globalRules(r.model!.rules).map((x) => [x.owner.path, x.owner.name, x.source])).toEqual([
      ["globals.elements.a", "link", "globals.elements.a"],
      ["globals.elements.a", "link", "globals.elements.a.axes.kind.subtle"],
    ]);
    expect(printAll(r, "rf")).toEqual(["a", 'a:where([data-rf-link-kind="subtle"])']);
    expect(printAll(r, "")).toEqual(["a", 'a:where([data-link-kind="subtle"])']);
    const def = { ...link.elements.a, axes: { kind: { default: { css: { color: "red" } }, subtle: {} } } };
    expect(printAll(await built({ elements: { a: def } }), "rf")).toEqual(["a", 'a:where(:not([data-rf-link-kind]), [data-rf-link-kind="default"])']);
  });
});

describe("conditions on an element (acceptance 2)", () => {
  it("one :where per selector of the key list; pseudo, at, env, hover wrappers; use stays data", async () => {
    const r = await built(
      {
        elements: {
          "h1, h2": { css: { margin: 0 }, states: { focusVisible: { css: { outlineStyle: "solid" } } }, at: { md: { css: { margin: 4 } } } },
          a: { css: { color: "red" }, states: { hover: { css: { color: "blue" } } }, when: [{ if: { env: "reduced-motion" }, css: { transition: "none" } }] },
          input: { pseudo: { placeholder: { css: { color: "gray" } } } },
          "::selection": { css: { color: "red" } },
          p: { use: ["colors.mixins.m"] },
        },
      },
      {},
      { breakpoints: { sm: 640, md: 768 }, colors: { link: "#2563eb", mixins: { m: { css: { color: "red" } } } } },
    );
    expect(errors(r)).toEqual([]);
    const got = printAll(r, "rf");
    expect(got).toContain("h1, h2");
    expect(got).toContain("h1:where(:focus-visible), h2:where(:focus-visible)");
    expect(got).toContain("@media (width >= 768px)|h1, h2");
    expect(got).toContain("@media (hover: hover)|a:where(:hover)");
    expect(got).toContain("@media (prefers-reduced-motion: reduce)|a");
    expect(got).toContain("input::placeholder");
    expect(got).toContain("::selection");
    expect(globalRules(r.model!.rules).find((x) => x.owner.path === "globals.elements.p")!.use).toEqual(["colors.mixins.m"]);
  });
});

describe("errors (acceptance 3)", () => {
  const comp = { components: { link: { axes: { kind: ["a", "b"] }, css: { color: "red" } } } };
  it("a name that is a component's", async () => {
    expect(errors(await built(link, {}, comp))).toEqual(["name.clash globals.elements.a.name"]);
  });
  it("a key holding a component's anchor class", async () => {
    const r = await built({ elements: { ".rf-link": { css: { color: "red" } }, "div .x, .rf-link:hover": { css: { color: "red" } } } }, { prefix: "rf" }, comp);
    expect(errors(r)).toEqual(['name.clash globals.elements[".rf-link"]', 'name.clash globals.elements["div .x, .rf-link:hover"]']);
  });
  it("axis without axes, and within, are the grammar's", async () => {
    const a = await built({ elements: { a: { when: [{ if: { axis: { kind: "x" } }, css: { color: "red" } }] } } });
    expect(codes(a)).toEqual(["condition.place"]);
    const w = await built({ elements: { a: { when: [{ if: { within: { part: "root" } }, css: { color: "red" } }] } } }, {}, comp);
    expect(codes(w)).toEqual(["condition.place"]);
  });
  it("a name compares kebab-cased: against a component's and against another element's", async () => {
    const c = { components: { "nav-link": { css: { color: "red" } } } };
    const r = await built({ elements: { a: { name: "navLink", css: { color: "red" } } } }, {}, c);
    expect(errors(r)).toEqual(["name.clash globals.elements.a.name"]);
    const two = await built({ elements: { a: { name: "nav-link", css: { color: "red" } }, b: { name: "navLink", css: { color: "red" } } } });
    expect(errors(two)).toEqual(["name.clash globals.elements.b.name"]);
  });
  it("a has without a part is an error; with a part it builds", async () => {
    const comp = { components: { b: { css: { color: "red" } } } };
    const bad = await built({ elements: { a: { when: [{ if: { has: { state: "checked" } }, css: { color: "red" } }] } } }, {}, comp);
    expect(errors(bad)).toEqual(["condition.place globals.elements.a.when[0]"]);
    const ok = await built({ elements: { a: { when: [{ if: { has: { part: "b.root", state: "checked" } }, css: { color: "red" } }] } } }, {}, comp);
    expect(errors(ok)).toEqual([]);
  });
  it("a mode entry is not built yet and leaves model.rules", async () => {
    const r = await built({ elements: { a: { css: { color: "red" }, when: [{ if: { mode: { theme: "dark" } }, css: { color: "white" } }] } } }, {}, { modes: { theme: ["light", "dark"] } });
    expect(errors(r)).toEqual([]);
    expect(r.messages.filter((m) => m.code === "build.not-yet").map((m) => m.path)).toEqual(["globals.elements.a.when[0]"]);
    expect(globalRules(r.model!.rules).map((x) => x.source)).toEqual(["globals.elements.a"]);
  });
});

describe("the selector key (item 5)", () => {
  const key = async (k: string) => {
    const r = await built({ elements: { [k]: { css: { color: "red" } } } });
    return r.messages.filter((m) => m.code.startsWith("shape.selector")).map((m) => `${m.level} ${m.code}`);
  };
  it("errors: an empty item, unbalanced, braces and a semicolon", async () => {
    for (const k of ["h1,,h2", ",", "a[href", "a)", 'a[title="x]', "a{b}", "a;b"]) expect(await key(k), k).toEqual(["error shape.selector"]);
  });
  it("a pseudo-class warns and points at the state key; structural ones and escapes do not", async () => {
    expect(await key("a:hover")).toEqual(["warning shape.selector-state"]);
    const r = await built({ elements: { "a:hover": { css: { color: "red" } } } });
    expect(r.messages.find((m) => m.code === "shape.selector-state")!.fix).toContain("states");
    for (const k of [":root", "li:not(.x)", "a\\,b", 'a[title="x,y"]', "h1, h2"]) expect(await key(k), k).toEqual([]);
  });
});

describe("pseudo-element keys (item 1)", () => {
  it("the :where goes before the trailing pseudo-element", async () => {
    const r = await built({ elements: { "p::first-line, em": { states: { hover: { css: { color: "red" } } } }, "::selection": { states: { focusVisible: { css: { color: "red" } } } } } });
    expect(errors(r)).toEqual([]);
    expect(printAll(r, "rf")).toEqual(["@media (hover: hover)|p:where(:hover)::first-line, em:where(:hover)", ":where(:focus-visible)::selection"]);
  });
  it("a pseudo block on a key already ending in a pseudo-element is build.pseudo-key", async () => {
    const r = await built({ elements: { "p::first-line": { pseudo: { after: { css: { content: '""' } } } } } });
    expect(errors(r)).toEqual(['build.pseudo-key globals.elements["p::first-line"].pseudo']);
  });
});


describe("an element works as a part does (Q894)", () => {
  const content = {
    css: { color: "black" },
    states: { hover: { css: { color: "blue" } }, disabled: { css: { opacity: 0.5 } } },
    when: [
      { if: { aria: "busy" }, css: { color: "red" } },
      { if: { data: "x" }, css: { color: "green" } },
    ],
    pseudo: { before: { css: { color: "red" } } },
  };
  const both = async () => built({ elements: { section: content } }, {}, { components: { b: content } });
  it("the same overlap and pseudo-content errors, the same disabled negation", async () => {
    const r = await both();
    const mine = (own: string) => r.messages.filter((m) => /^(cascade|build\.pseudo)/.test(m.code) && m.path.startsWith(own)).map((m) => [m.code, m.problem.replace(own, "X").replace(/\bb\.root|\bsection\b|\bb\b/g, "X")]);
    const part = mine("components.b");
    const el = mine("globals.elements.section");
    expect(part.map((x) => x[0]).sort()).toEqual(["build.pseudo-content", "cascade.overlap"]);
    expect(el.map((x) => x[0]).sort()).toEqual(part.map((x) => x[0]).sort());
    const overlap = (own: string) => r.messages.find((m) => m.code === "cascade.overlap" && m.path.startsWith(own))!;
    expect(overlap("globals.elements.section").problem).toContain("globals.elements.section");
    const norm = (t: string): string => t.replace(/components\.b(\.root)?|globals\.elements\.section|\bb(\.root)?\b/g, "X");
    expect(norm(overlap("globals.elements.section").problem)).toBe(norm(overlap("components.b").problem));
  });
  it("the same disabled negation on a hover entry (and the disabled entry itself bare)", async () => {
    const plain = { css: { color: "black" }, states: { hover: { css: { color: "blue" } }, disabled: { css: { opacity: 0.5 } } }, when: [{ if: { state: { any: ["hover", "checked"] } }, css: { outline: "none" } }] };
    const r = await built({ elements: { section: plain } }, {}, { components: { b: plain } });
    expect(errors(r)).toEqual([]);
    const NOT = ':not(:disabled, [disabled], [aria-disabled="true"])';
    const sel = (x: Rule): string[] => (x.owner.kind === "part" ? printPartRule(x, r.model!.context, "rf") : printGlobalRule(x, r.model!.context, "rf"))!.map((p) => `${p.wrappers.length}|${p.selector.replace(/^\.rf-b|^section/, "X")}`);
    const of = (kind: string) => r.model!.rules.filter((x) => x.owner.kind === kind).map((x) => [x.condition.state?.not, x.negatesDisabled === true, sel(x)]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    expect(of("global")).toEqual(of("part"));
    expect(of("global").find((x) => x[0] !== undefined)![2]).toEqual([`1|X:where(:hover${NOT})`]);
    expect(of("global").some((x) => x[1] === true)).toBe(true);
  });
  it("the axis-tie note names the element with its path", async () => {
    const r = await built({ elements: { a: { name: "link", axes: { kind: { x: { css: { color: "red" } } }, size: { y: { css: { color: "blue" } } } }, css: {} } } });
    const note = r.messages.find((m) => m.code === "cascade.axis-tie");
    expect(note?.problem).toContain("on globals.elements.a;");
  });
});

describe("the globals examples (acceptance 4)", () => {
  const dir = [process.env["REFRACT_EXAMPLES_DIR"], join(process.cwd(), "../../../../notes/scratch/subsystem-examples")].find((c) => c !== undefined && existsSync(join(c, "globals")));
  const required = Boolean(process.env["CI"] ?? process.env["REFRACT_EXAMPLES_DIR"]);
  if (!dir && required) it("the examples corpus is found", () => expect.fail("the examples corpus is missing: set REFRACT_EXAMPLES_DIR"));
  const suite = dir ? describe : describe.skip;
  const files = dir ? ["02-one-element", "06-elements-use-mixins", "08-axes", "10-breakpoint", "11-env", "12-pseudo-elements", "13-selectors", "16-beast-mode"].map((f) => `${f}.ts`).filter((f) => existsSync(join(dir, "globals", f))) : [];
  suite("built and printed", () => {
    it.each(files)("%s", async (f) => {
      const theme = ((await import(/* @vite-ignore */ pathToFileURL(join(dir!, "globals", f)).href)) as R)["default"];
      const r = await build(structuredClone(theme), { adapters: [] } as never);
      expect(errors(r).filter((e) => !e.startsWith("build.not-yet"))).toEqual([]);
      const rules = globalRules(r.model!.rules);
      const printed = rules.flatMap((x) => printGlobalRule(x, r.model!.context, "rf") ?? []);
      console.log(`${f}: ${rules.length} global rules, ${printed.length} printed`);
    });
    // a child theme (extends the file's default) builds as its own theme: it keeps the element's name and axes
    it("16-beast-mode.ts child (extends the default)", async () => {
      const mod = (await import(/* @vite-ignore */ pathToFileURL(join(dir!, "globals", "16-beast-mode.ts")).href)) as R;
      const r = await build(structuredClone(mod["child"]), { adapters: [] } as never);
      expect(errors(r)).toEqual([]);
      const a = globalRules(r.model!.rules).filter((x) => x.owner.path === "globals.elements.a");
      expect(a.map((x) => x.owner.name)).toEqual(a.map(() => "link"));
      expect(a.length).toBeGreaterThan(2);
    });
  });
});
