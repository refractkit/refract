// Step 243: every attribute a theme prints is compared by its printed name. A pair written with the same letters, refused before, stays `name.clash`; a pair found only as printed warns
// (`name.attribute-twice`). Each row is read in kebab-case, camelCase and mixed.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>;
type N = (name: string) => string;
const NONE = { adapters: [] } as unknown as RefractConfig;
const camel: N = (s) => s.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const kebab: N = (s) => s;
const SPELLINGS: [string, N, N][] = [["kebab", kebab, kebab], ["camel", camel, camel], ["mixed", camel, kebab]];

const ax = (): R => ({ sm: { css: { color: "#222222" } }, lg: { css: { color: "#111111" } } });
const comp = (axes?: R): R => ({ css: { display: "flex" }, ...(axes && { axes }) });
const mode = (n: string): R => ({ modes: { [n]: { values: ["sm", "lg"] } } });
const link = (axis: string): R => ({ globals: { elements: { a: { name: "link", css: { color: "#111111" }, axes: { [axis]: ax() } } } } });
const BP = { breakpoints: { md: 600 } };
const columns = { ...BP, layout: { columns: { size: 12 } } };

const said = async (theme: R) =>
  (await build({ format: 2, ...theme } as never, NONE)).messages.filter((m) => m.level !== "note" && m.code.startsWith("name."));
const E = "error name.clash";
const W = "warning name.attribute-twice";

// [theme by spelling, what the kebab spelling gives, what camel and mixed give]
const ROWS: Record<string, [(n: N, n2: N) => R, string, string]> = {
  "a mode and a component's axis": [(n) => ({ ...mode(n("button-size")), components: { button: comp({ size: ax() }) } }), E, W],
  "the axes of two components": [(n, n2) => ({ components: { card: comp({ [n("header-tone")]: ax() }), [n2("card-header")]: comp({ tone: ax() }) } }), E, W],
  "a responsive axis and the component's own": [(n) => ({ ...BP, components: { card: comp({ size: { ...ax(), $responsive: true }, [n("size-md")]: ax() }) } }), E, W],
  "a responsive axis and another component's": [(n) => ({ ...BP, components: { button: comp({ size: { ...ax(), $responsive: true } }), [n("button-size")]: comp({ md: ax() }) } }), W, W],
  "a responsive axis and a mode": [(n) => ({ ...BP, ...mode(n("button-size-md")), components: { button: comp({ size: { ...ax(), $responsive: true } }) } }), W, W],
  "a responsive axis at a camelCase breakpoint and a mode": [(n) => ({ breakpoints: { mdWide: 900 }, ...mode(n("button-size-md-wide")), components: { button: comp({ size: { ...ax(), $responsive: true } }) } }), W, W],
  "a global element's axis and a mode": [(n) => ({ ...mode(n("link-tone")), ...link("tone") }), W, W],
  "a global element's axis and a component's": [(n, n2) => ({ components: { [n("link-nav")]: comp({ tone: ax() }) }, ...link(n2("nav-tone")) }), W, W],
  "a column's attribute and a mode": [(n) => ({ ...columns, ...mode(n("col-span")), components: { card: comp() } }), W, W],
  "a column's attribute at a breakpoint and a component's axis": [(n) => ({ ...columns, components: { [n("col-span")]: comp({ md: ax() }) } }), W, W],
  "a column's offset and a mode": [(n) => ({ ...columns, ...mode(n("col-offset-md")), components: { card: comp() } }), W, W],
  "the container's variant and a mode": [(n) => ({ layout: { container: { base: "fluid", narrow: { maxWidth: 600 } } }, ...mode(n("container-variant")), components: { card: comp() } }), W, W],
};

describe("two names that print one attribute", () => {
  for (const [row, [theme, plain, other]] of Object.entries(ROWS))
    for (const [spelling, a, b] of SPELLINGS)
      it(`${row}, ${spelling}`, async () => {
        const got = await said(theme(a, b));
        expect(got.map((m) => `${m.level} ${m.code}`)).toEqual([spelling === "kebab" ? plain : other]);
      });

  for (const [spelling, a, b] of SPELLINGS)
    it(`stays silent where no two print one name, ${spelling}`, async () => {
      expect(await said({ ...columns, ...mode(a("button-tone")), components: { button: comp({ size: { ...ax(), $responsive: true } }), [b("button-tone")]: comp() }, ...link("tone") })).toEqual([]);
    });

  it("names both paths and what to do", async () => {
    const [m] = await said({ ...mode("linkTone"), ...link("tone") });
    expect([m!.path, m!.problem, m!.fix]).toEqual(["globals.elements.a.axes.tone", "modes.linkTone and globals.elements.a.axes.tone both print the attribute data-rf-link-tone, so setting it in the page switches both; an error from 0.3", "rename one of the two"]);
  });

  it("keeps the text of the errors it had", async () => {
    const [m] = await said({ ...BP, components: { card: comp({ size: { ...ax(), $responsive: true }, "size-md": ax() }) } });
    expect([m!.path, m!.problem]).toEqual(["components.card.axes.size-md", 'the axis "size-md" and the responsive axis "size" would both write the attribute data-…-card-size-md']);
  });

  it("warns for a mode that prints the attribute retheme.apply sets", async () => {
    const got = await said({ ...mode("retheme"), components: { card: comp() } });
    expect(got.map((m) => [m.code, m.path])).toEqual([["name.attribute-twice", "modes.retheme"]]);
  });

  it("names the attribute with the theme's prefix", async () => {
    const r = await build({ format: 2, ...mode("linkTone"), ...link("tone") } as never, { prefix: "acme", adapters: [] } as unknown as RefractConfig);
    expect(r.messages.find((m) => m.code === "name.attribute-twice")!.problem).toContain("print the attribute data-acme-link-tone,");
  });

  it("says one thing of an element whose name is a component's or another element's", async () => {
    const named = (n: string): R => ({ name: n, css: { color: "#111111" }, axes: { tone: ax() } });
    expect((await said({ components: { link: comp({ tone: ax() }) }, ...link("tone") })).map((m) => m.code)).toEqual(["name.clash"]);
    expect((await said({ globals: { elements: { a: named("navLink"), "a.nav": named("nav-link") } } })).map((m) => m.code)).toEqual(["name.clash"]);
  });

  it("gives one message to each later name", async () => {
    const got = await said({ ...mode("card-header-tone"), components: { card: comp({ "header-tone": ax() }), cardHeader: comp({ tone: ax() }) } });
    expect(got.map((m) => [m.code, m.path])).toEqual([["name.clash", "components.card.axes.header-tone"], ["name.attribute-twice", "components.cardHeader.axes.tone"]]);
  });
});
