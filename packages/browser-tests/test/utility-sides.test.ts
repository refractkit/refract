// Two utility classes on one element, one for the whole and one for a side or corner: the narrower wins whatever the order in the class attribute. A logical and a physical class of one side win by name.
import { describe, expect, it } from "vitest";
import { built } from "../src/fixture.ts";
import { withPage } from "../src/index.ts";
import { pageOf } from "../src/worked.ts";

const theme = {
  format: 2,
  layout: { spacing: { sm: 4, md: 8, lg: 16 } },
  borders: { width: { thin: 1, mid: 3, thick: 5 }, radius: { sm: 2, md: 6, lg: 12 } },
  utilities: { spacing: true, borders: true, radii: true },
};
/** classes → the computed longhands that must hold. */
const CASES: [string, Record<string, string>][] = [
  ["x-border-thin x-border-s-thick", { borderLeftWidth: "5px", borderRightWidth: "1px" }],
  ["x-border-x-mid x-border-e-thick x-border-thin", { borderRightWidth: "5px", borderLeftWidth: "3px", borderTopWidth: "1px" }],
  ["x-border-thin x-border-be-thick x-border-bs-mid", { borderBottomWidth: "5px", borderTopWidth: "3px", borderLeftWidth: "1px" }],
  ["x-rounded-sm x-rounded-s-md x-rounded-ss-lg", { borderTopLeftRadius: "12px", borderBottomLeftRadius: "6px", borderTopRightRadius: "2px" }],
  ["x-rounded-e-md x-rounded-ee-lg", { borderTopRightRadius: "6px", borderBottomRightRadius: "12px" }],
  ["x-rounded-s-lg x-rounded-tl-md", { borderTopLeftRadius: "6px", borderBottomLeftRadius: "12px" }],
  ["x-pl-md x-ps-lg", { paddingLeft: "16px" }],
  ["x-rounded-ss-md x-rounded-tl-lg", { borderTopLeftRadius: "12px" }],
  ["x-rounded-bl-md x-rounded-es-lg", { borderBottomLeftRadius: "12px" }],
  ["x-p-sm x-py-md x-pt-lg", { paddingTop: "16px", paddingBottom: "8px", paddingLeft: "4px" }],
  ["x-m-sm x-mb-lg", { marginBottom: "16px", marginTop: "4px" }],
];

describe("a side or corner class after the whole", () => {
  it.each(["chromium", "webkit"] as const)("%s", async (engine) => {
    const sheet = await built(theme, "x");
    const rows = CASES.flatMap(([c], i) => [`<div id="a${i}" class="${c}"></div>`, `<div id="b${i}" class="${c.split(" ").reverse().join(" ")}"></div>`]).join("");
    const got = await withPage(engine, pageOf(sheet.css, rows), (page) =>
      page.evaluate((cases) => cases.flatMap(([, want], i) => ["a", "b"].map((w) => {
        const style = getComputedStyle(document.getElementById(`${w}${i}`)!) as unknown as Record<string, string>;
        return Object.fromEntries(Object.keys(want as object).map((k) => [k, style[k]]));
      })), CASES));
    expect(got).toEqual(CASES.flatMap(([, want]) => [want, want]));
  });
});
