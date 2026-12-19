// 130b items 1 and 2 (R-OUT-9, Q440, ADR 0003 decisions 1 and 9): the attribute can be set before first paint (the inline script and the server form), and an absent attribute follows the OS with no script.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { firstPaint } from "@theme-registry/refract-css/first-paint";
import { computed, emulateMedia, ENGINES, setAttr, withPage } from "../src/index.ts";
import { pageOf, worked } from "../src/worked.ts";
import type { Worked } from "../src/worked.ts";

const TOKEN = "--df-colors-surface"; // a colour the theme mode changes (light: neutral-50, dark: neutral-900)
const readme = readFileSync(new URL("../../refract-css/README.md", import.meta.url), "utf8");
const value = (w: Worked, mode: "light" | "dark"): string => w.core.spell(w.core.entryAt(w.model, "colors.surface", { theme: mode })!.value!, "oklch");
const text = (s: string): string => s.replace(/\s+/g, " ");

describe("item 1: the documented forms", () => {
  const fp = firstPaint({ prefix: "df", values: ["light", "dark"] });
  it("the script and the server form are the ones the css adapter's README documents", () => {
    expect(fp.attribute).toBe("data-df-theme");
    expect(readme).toContain(fp.script);
    expect(readme).toContain(`<html ${fp.serverAttribute("dark")}>`);
    expect(fp.serverAttribute(undefined)).toBe("");
    expect(() => fp.serverAttribute("system")).toThrow(/not a value of the theme mode/);
  });
  it("the script cannot close its tag, the nonce is carried, the server value is HTML-escaped, the default key follows the prefix", () => {
    const f = firstPaint({ prefix: "df", values: ["a</script><!--", 'x"y'], nonce: 'n"1' });
    expect(f.script).not.toContain("<");
    expect(f.scriptTag).toMatch(/^<script nonce="n&quot;1">/);
    expect(f.scriptTag.slice(1).split("</script>")).toHaveLength(2); // one closing tag only
    expect(f.serverAttribute('x"y')).toBe('data-df-theme="x&quot;y"');
    expect(firstPaint({ prefix: "", values: ["a"] }).script).toContain('"refract-theme"');
    expect(firstPaint({ prefix: "df", values: ["a"] }).script).toContain('"df-theme"');
  });
  it("a prefix of its own and a mode of its own change the names", () => {
    const f = firstPaint({ prefix: "", mode: "tone", values: ["calm"], storageKey: "k" });
    expect(f.attribute).toBe("data-tone");
    expect(f.script).toContain('localStorage.getItem("k")');
  });
});

describe.each(ENGINES)("first paint, %s", (engine) => {
  // a script right after the stylesheet records what the root holds at the point the first frame could be built from: before <body> exists
  const probe = `<script>window.__first={attr:document.documentElement.getAttribute("data-df-theme"),value:getComputedStyle(document.documentElement).getPropertyValue("${TOKEN}").trim()}</script>`;
  const page = (w: Worked, head: string, htmlAttr = ""): string => pageOf(w.css, "<p>x</p>", head).replace("<html>", `<html ${htmlAttr}>`).replace("</style>", `</style>${probe}`);
  const first = (p: import("playwright-core").Page): Promise<{ attr: string | null; value: string }> => p.evaluate(() => (window as unknown as { __first: { attr: string | null; value: string } }).__first);

  it("the inline script sets the stored choice before the stylesheet is used, against an OS that says the opposite", async () => {
    const w = await worked();
    const fp = firstPaint({ prefix: "df", values: ["light", "dark"] });
    const got = await withPage(engine, page(w, fp.scriptTag), first, { colorScheme: "light", initScript: `localStorage.setItem("df-theme","dark")` });
    expect(got.attr).toBe("dark");
    expect(text(got.value)).toBe(value(w, "dark"));
  });
  it("the inline script ignores a stored value the theme does not declare, and a missing one: the attribute stays absent and the OS decides", async () => {
    const w = await worked();
    const fp = firstPaint({ prefix: "df", values: ["light", "dark"] });
    const bad = await withPage(engine, page(w, fp.scriptTag), first, { colorScheme: "dark", initScript: `localStorage.setItem("df-theme","system")` });
    expect(bad.attr).toBeNull();
    expect(text(bad.value)).toBe(value(w, "dark"));
    const none = await withPage(engine, page(w, fp.scriptTag), first, { colorScheme: "light" });
    expect(none.attr).toBeNull();
    expect(text(none.value)).toBe(value(w, "light"));
  });
  it("the server form: the attribute in the HTML gives the right values at first style, with no script", async () => {
    const w = await worked();
    const fp = firstPaint({ prefix: "df", values: ["light", "dark"] });
    const got = await withPage(engine, page(w, "", fp.serverAttribute("dark")), first, { colorScheme: "light" });
    expect(got.attr).toBe("dark");
    expect(text(got.value)).toBe(value(w, "dark"));
  });
});

describe.each(ENGINES)("item 2: an absent attribute follows the OS with no script, %s", (engine) => {
  it("dark OS, no attribute: dark values; light OS: light values; the attribute wins over the OS either way; removing it hands back to the OS", async () => {
    const w = await worked();
    await withPage(engine, pageOf(w.css, "<p>x</p>"), async (page) => {
      const read = (): Promise<string> => computed(page, ":root", TOKEN).then(text);
      await emulateMedia(page, "dark");
      expect(await read()).toBe(value(w, "dark"));
      await emulateMedia(page, "light");
      expect(await read()).toBe(value(w, "light"));
      // the attribute beats the OS: light under a dark OS, dark under a light OS
      await setAttr(page, "html", "data-df-theme", "dark");
      expect(await read()).toBe(value(w, "dark"));
      await emulateMedia(page, "dark");
      await setAttr(page, "html", "data-df-theme", "light");
      expect(await read()).toBe(value(w, "light"));
      // absent again: the OS (dark) decides
      await setAttr(page, "html", "data-df-theme", null);
      expect(await read()).toBe(value(w, "dark"));
    }, { colorScheme: "light" });
  });
});
