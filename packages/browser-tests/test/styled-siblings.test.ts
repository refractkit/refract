// The styled-components output's child-counting states beside the `<style>` elements styled-components writes in a server file: each matches the child a page without them would give, at one pseudo-class's weight.
import { describe, expect, it } from "vitest";
import { safeSelector } from "../../refract-styled-components/src/stylis.ts";
import { ENGINES, withPage } from "../src/index.ts";

const STATES = { first: ":first-child", last: ":last-child", only: ":only-child", odd: ":nth-child(odd)", even: ":nth-child(even)" };
const LISTS: [string, string[]][] = [
  ["sL sL sL", ["first odd", "even", "last odd"]],
  ["L sL L", ["first odd", "even", "last odd"]],
  ["sL L", ["first odd", "last even"]],
  ["sL", ["first last only odd"]],
];

describe.each(ENGINES)("%s", (engine) => {
  it("counts the elements and not the styles, and weighs one pseudo-class", async () => {
    const css = Object.entries(STATES).flatMap(([name, s]) => [`li${safeSelector(s)} { --${name}: ${name}; }`, `li:nth-child(n) { --w-${name}: later; }`, `li${safeSelector(s)} { --w-${name}: ${name}; }`, `li${safeSelector(s)} { --x-${name}: ${name}; }`, `li:nth-child(n) { --x-${name}: later; }`]);
    const html = `<!doctype html><style>${css.join("\n")}</style>${LISTS.map(([l]) => `<ul>${l.replace(/ /g, "").replace(/s/g, "<style data-styled></style>").replace(/L/g, "<li>x</li>")}</ul>`).join("")}`;
    await withPage(engine, html, async (page) => {
      const got = await page.evaluate((names) => [...document.querySelectorAll("ul")].map((ul) => [...ul.querySelectorAll("li")].map((li) => {
        const read = (p: string): string[] => names.map((n) => getComputedStyle(li).getPropertyValue(`--${p}${n}`).trim());
        return { is: read("").filter(Boolean).join(" "), over: read("w-").filter((v) => v !== "later").join(" "), under: read("x-").filter((v) => v !== "later").join(" ") };
      })), Object.keys(STATES));
      expect(got.map((l) => l.map((x) => x.is))).toEqual(LISTS.map(([, want]) => want));
      // a rule of the same weight loses to the state written after it, and beats the one written before it
      expect(got.map((l) => l.map((x) => x.over))).toEqual(LISTS.map(([, want]) => want));
      expect(got.flat().every((x) => x.under === "")).toBe(true);
    });
  });
});
