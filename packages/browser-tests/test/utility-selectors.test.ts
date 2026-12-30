// Step 116 (M2.5.T1.S4): the mode and group- prefixes of the utilities in three engines. The CSS adapter prints no utility yet, so the sheet is theme.css plus one rule per class, on the selector `selector()` gives.
// Each class sets `order: 1` (not inherited), so a reading says whether the class matches.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { selector } from "@refractkit/css";
import { built } from "../src/fixture.ts";
import { computed, ENGINES, setAttr, withPage } from "../src/index.ts";
import { pageOf } from "../src/worked.ts";

const theme = {
  colors: { ink: ["#0e1117", "#f3f4f6"] },
  components: { hero: { sets: { theme: "dark" } } },
  utilities: { colors: { include: { properties: ["bg"] }, states: ["hover", "group-hover", "group-data-state=open"], modes: ["dark", "light"] } },
};
const page = async (): Promise<string> => {
  const s = await built(theme, "df");
  // the adapter's own model has no utility rules (`utilities: false`): they are read from the build's
  const model = (await build(theme as never, { prefix: "df", adapters: [] } as never)).model!;
  const rules = model.rules
    .filter((r) => r.owner.kind === "utility" && r.owner.name!.endsWith("bg-ink"))
    .flatMap((r) => selector(r, model, s.core, { prefix: "df" })!.map((p) => p.wrappers.reduceRight((body, w) => `${w} { ${body} }`, `${p.selector} { order: 1 }`)));
  const u = (id: string, name: string, attrs = ""): string => `<b id="${id}" class="df-${name}:bg-ink" ${attrs}>x</b>`;
  const body = `
    <div data-df-theme="dark">${u("outer-dark", "dark")}${u("outer-light", "light")}<div data-df-theme="light">${u("in-dark", "dark")}${u("in-light", "light")}</div></div>
    ${u("os-dark", "dark")}${u("os-light", "light")}
    <div data-df-theme="light">${u("own", "dark", 'data-df-theme="dark"')}</div>
    <div class="df-hero">${u("in-hero", "dark")}</div><p class="df-hero df-dark:bg-ink" id="is-hero">x</p>
    <div id="group" data-df-group class="df-group-hover:bg-ink" style="padding:20px"><b id="title">t</b>${u("in-group", "group-hover")}${u("group-open", "group-data-state=open")}</div>
    <section data-df-theme="light">${u("island-dark", "dark")}${u("island-light", "light")}</section>
    <div id="outer" data-df-group style="padding:20px"><b id="outer-title">t</b><div id="inner" data-df-group style="padding:20px"><b id="inner-title">t</b>${u("nested", "group-hover")}</div></div>
    <div id="away" style="height:40px">${u("no-group", "group-hover")}</div>`;
  if (rules.length < 6) throw new Error(`the sheet holds ${rules.length} utility rules`);
  return pageOf(s.css, body, `<style>${rules.join("\n")}</style>`);
};

describe.each(ENGINES)("mode and group- prefixes, %s", (engine) => {
  it("outer dark with inner light: both match; the element itself and a part that sets the value count", async () => {
    await withPage(engine, await page(), async (p) => {
      const on = async (id: string): Promise<boolean> => (await computed(p, `#${id}`, "order")) === "1";
      expect([await on("in-dark"), await on("in-light"), await on("outer-dark"), await on("outer-light")]).toEqual([true, true, true, false]);
      expect([await on("own"), await on("in-hero"), await on("is-hero")]).toEqual([true, true, true]);
      expect(await on("os-dark")).toBe(false); // the OS is light
    }, { colorScheme: "light" });
  });

  it("the OS's dark counts while the root has no attribute; a written light beats it", async () => {
    await withPage(engine, await page(), async (p) => {
      const on = async (id: string): Promise<boolean> => (await computed(p, `#${id}`, "order")) === "1";
      expect([await on("os-dark"), await on("os-light")]).toEqual([true, false]);
      // a light section lower down does not switch the media copy off: both hold in it
      expect([await on("island-dark"), await on("island-light")]).toEqual([true, true]);
      await setAttr(p, "html", "data-df-theme", "light");
      expect([await on("island-dark"), await on("island-light")]).toEqual([false, true]);
      expect([await on("os-dark"), await on("os-light")]).toEqual([false, true]);
      await setAttr(p, "html", "data-df-theme", "dark");
      expect([await on("os-dark"), await on("os-light")]).toEqual([true, false]);
    }, { colorScheme: "dark" });
  });

  it("group-hover: reacts to the marked ancestor, never on it or outside one; group-data-state=open: to its attribute", async () => {
    await withPage(engine, await page(), async (p) => {
      const on = async (sel: string): Promise<boolean> => (await computed(p, sel, "order")) === "1";
      await p.locator("#away").hover();
      expect(await on("#in-group")).toBe(false);
      await p.locator("#title").hover();
      expect([await on("#in-group"), await on("#group"), await on("#no-group")]).toEqual([true, false, false]);
      expect(await on("#nested")).toBe(false);
      // a group inside a group: the outer one alone is enough
      await p.locator("#outer-title").hover();
      expect([await on("#nested"), await on("#in-group")]).toEqual([true, false]);
      await p.locator("#inner-title").hover();
      expect(await on("#nested")).toBe(true);
      expect(await on("#group-open")).toBe(false);
      await setAttr(p, "#group", "data-state", "open");
      expect(await on("#group-open")).toBe(true);
    });
  });
});
