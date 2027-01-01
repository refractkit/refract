// No property a browser takes is called a typo (M2.6.T1.S6): every name the engine lists and supports goes through a real build, which has to say nothing about it.
// A failure after a Playwright update names the new properties: add them to MORE in packages/refract/scripts/gen-css-names.mjs and run it.
import { build } from "@refractkit/core/build";
import { describe, expect, it } from "vitest";
import { ENGINES, withPage } from "../src/index.ts";

/** Names an engine lists that are no property of an element, each with the reason. */
const NOT_OURS: Record<string, string> = {
  cssFloat: "the script's name for float; in css it is no property",
  size: "a descriptor of @page: it does nothing on an element, and the build says so",
  pageOrientation: "a descriptor of @page, as size",
};
const PREFIXED = /^(?:webkit|moz|ms|apple|epub|khtml)[A-Z]/;

/** The camelCase names `document.documentElement.style` has, own or inherited, that `CSS.supports` takes. */
const supported = (): string[] => {
  const found = new Set<string>();
  for (let o: object | null = document.documentElement.style; o !== null; o = Object.getPrototypeOf(o) as object | null) for (const k of Object.getOwnPropertyNames(o)) found.add(k);
  return [...found].filter((k) => /^[a-z]+(?:[A-Z][a-z]*)*$/.test(k) && CSS.supports(k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), "inherit") || k === "cssFloat").sort();
};
/** What the build says about the names. Any other error is thrown: it would end the build before the names are read. */
const said = async (names: readonly string[]): Promise<string[]> => {
  const css = Object.fromEntries(names.map((n) => [n, "inherit"]));
  const r = await build({ format: 2, components: { box: { css } } } as never, { adapters: [] });
  const ours = r.messages.filter((m) => /^name\.(?:misspelled|unknown)-property$/.test(m.code));
  const other = r.messages.filter((m) => m.level === "error" && !ours.includes(m));
  if (other.length > 0) throw new Error(`the build stopped for another reason: ${other.map((m) => `${m.code} ${m.path}`).join(", ")}`);
  return ours.map((m) => `${m.code} ${m.path.split(".").pop()!}`);
};

describe.each(ENGINES)("the CSS property names, %s", (engine) => {
  it("every property the engine takes on an element builds with no message", async () => {
    const names = await withPage(engine, "<p>x</p>", (page) => page.evaluate(supported));
    const ours = names.filter((n) => !PREFIXED.test(n) && !(n in NOT_OURS));
    expect(ours.length).toBeGreaterThan(400); // the page was read: an empty list would pass for nothing
    expect(ours).toEqual(expect.arrayContaining(["color", "borderTopWidth", "zIndex"]));
    expect(await said(ours)).toEqual([]);
  });
});

it("the exceptions are still what they are, and a typo beside them is found", async () => {
  expect(await said(Object.keys(NOT_OURS))).toEqual(["name.unknown-property cssFloat", "name.misspelled-property size", "name.misspelled-property pageOrientation"]);
  expect(await said(["color", "colr"])).toEqual(["name.misspelled-property colr"]);
  await expect(said(["Color", "colr"])).rejects.toThrow("the build stopped for another reason: name.css-case");
});
