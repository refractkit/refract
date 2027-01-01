// The sheets for shadow roots (ADR 0003 decision 7, step 216): what prints for `shadow`, `prefix` and `root: ":host"`. What the browsers compute is in packages/browser-tests/test/shadow-roots.test.ts.
import { build } from "@refractkit/core/build";
import { describe, expect, it } from "vitest";
import { css } from "../src/index.js";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ref = (path: string): R => ({ ref: path });
const theme: R = {
  format: 2,
  breakpoints: { md: 768 },
  modes: { tone: { values: ["calm", "loud"], default: "calm" } },
  colors: { ink: ["#222222", "#dddddd"], paper: ["#ffffff", "#000000"], fill: { base: "#111111", modes: { tone: { loud: "#eeeeee" } } } },
  layout: { spacing: { pad: { base: 4, at: { md: 6 } } } },
  globals: { themeSurface: { color: ref("colors.ink"), background: ref("colors.paper") }, reducedMotion: "scoped" },
  components: { card: { vars: { gap: "3px" }, axes: { kind: { soft: { css: { color: ref("colors.ink") } } } }, css: { background: ref("colors.fill"), paddingTop: ref("layout.spacing.pad"), columnGap: { local: "gap" } }, when: [{ if: { mode: { tone: "loud" } }, css: { outlineWidth: 3 } }] } },
  utilities: { spacing: { include: { properties: ["paddingLeft"] }, modes: ["dark"] } },
};
const run = async (options: R = {}, config: R = {}, raw: R = theme): Promise<{ text: string; files: string[]; codes: string[]; notes: string[] }> => {
  const r = (await build(raw as never, { prefix: "df", content: [], adapters: [{ use: "css", ...options }], ...config } as never, { adapters: { css } } as never)) as R;
  expect(r["messages"].filter((m: R) => m["level"] === "error")).toEqual([]);
  return { text: r["outputs"]["css"]["theme.css"], files: Object.keys(r["outputs"]["css"]), codes: r["messages"].filter((m: R) => m["level"] !== "note" && !m["code"].startsWith("config.")).map((m: R) => m["code"]), notes: r["messages"].filter((m: R) => m["level"] === "note").map((m: R) => m["code"]) };
};

describe("sheets for shadow roots", () => {
  it("prefix renames the variables and the mode attributes, and nothing else", async () => {
    const [page, own] = await Promise.all([run(), run({ prefix: "card" })]);
    expect(own.text).toBe(page.text.replace(/--(_?)df-/g, "--$1card-").replace(/data-df-(theme|tone)(?=[\]=])/g, "data-card-$1"));
    expect(own.text).toContain(".df-card:where(:not([data-df-card-kind])");
  });

  it("isolated is rooted at the host; root: \":host\" prints the same with the theme's names", async () => {
    const [isolated, host] = await Promise.all([run({ shadow: "isolated", prefix: "card", derivations: false }), run({ derivations: false }, { root: ":host" })]);
    expect(isolated.codes).toEqual([]);
    expect(isolated.text).not.toContain(":root");
    expect(isolated.text).toMatch(/:host \{\n {4}--card-/);
    expect(isolated.text).toContain(':host(:where([data-card-tone="loud"])),\n  [data-card-tone="loud"] {');
    expect(isolated.text).toContain(":host(:not(:where([data-card-theme]))) {");
    expect(isolated.text).toMatch(/:host,\s+\*,\s+::before,\s+::after/);
    expect(isolated.text).not.toMatch(/:where\(:host[,)]/); // matched differently by the browsers
    expect(host.text).toBe(isolated.text.replace(/--(_?)card-/g, "--$1df-").replace(/data-card-(theme|tone)(?=[\]=])/g, "data-df-$1"));
  });

  it("inherit has nothing on a root: the mode blocks and the rules are the page's", async () => {
    const [page, inherit] = await Promise.all([run(), run({ shadow: "inherit" })]);
    expect(inherit.text).not.toMatch(/:root|:host/);
    const tail = (x: string): string => x.slice(x.indexOf("@layer refract.base.parts {"), x.indexOf("@layer refract.base.utilities {"));
    expect(tail(inherit.text)).toBe(tail(page.text));
    expect(inherit.text).toContain('[data-df-tone="loud"] {\n    --df-color-fill');
  });

  it("says what such a sheet can't do: a class that reads the page's attribute, and retheme", async () => {
    expect((await run({ shadow: "inherit" })).codes).toEqual(["css.shadow-outside"]);
    // a theme with a ladder has a derivations module; it changes the page's root, so this sheet has none and says so
    const derived = { ...theme, colors: { ...theme["colors"], brand: { ladder: "#6d28d9" } } };
    const both = await Promise.all([{}, { shadow: "isolated", prefix: "card" }, { shadow: "isolated", prefix: "card", derivations: false }].map((o) => run(o, {}, derived)));
    expect(both.map((x) => [x.files.includes("derivations.js"), x.notes.includes("css.no-derivations"), x.codes])).toEqual([[true, false, []], [false, true, []], [false, false, []]]);
  });

  const scoped = { ...theme, globals: { ...theme["globals"], elements: { ":root": { css: { colorScheme: "light dark" } }, html: { css: { margin: 0 } } } } };
  const island = { themes: [{ name: "base", theme: scoped }, { name: "ocean", theme: { format: 2, extends: scoped, colors: { paper: "#e0f0ff" } }, route: "island" }] };
  const sheets = async (options: R): Promise<{ out: Record<string, string>; messages: R[] }> => {
    const r = (await build(scoped as never, { prefix: "df", content: [], adapters: [{ use: "css", ...options }], ...island } as never, { adapters: { css } } as never)) as R;
    return { out: r["outputs"]["css"], messages: r["messages"] };
  };

  it("an island takes the instance's prefix everywhere, the scoped motion floor too", async () => {
    const { out } = await sheets({ prefix: "card" });
    expect(Object.values(out).filter((x) => typeof x === "string" && x.includes("@layer")).join("\n")).not.toContain("data-df-brand");
    expect(out["theme.css"]).toContain('[data-card-brand="ocean"]');
  });

  it("around an inherit sheet an island reaches in with variables only: a warning; isolated has none", async () => {
    const of = async (o: R): Promise<string[]> => (await sheets(o)).messages.filter((m) => m["code"] === "css.shadow-outside" && m["path"].startsWith("brands.")).map((m) => m["path"]);
    expect(await of({ shadow: "inherit" })).toEqual(["brands.ocean"]);
    expect(await of({ shadow: "isolated", prefix: "card" })).toEqual([]);
    expect(await of({})).toEqual([]);
  });

  it("an author's :root rule stands on the host, and is left out of an inherit sheet", async () => {
    const at = async (o: R): Promise<string | undefined> => /([^\n{]*) \{\n\s*color-scheme: light dark;/.exec((await sheets(o)).out["theme.css"]!)?.[1]?.trim();
    expect(await Promise.all([{}, { shadow: "isolated", prefix: "card" }, { shadow: "inherit" }].map(at))).toEqual([":root", ":host", undefined]);
  });

  it("the page's instance writes the helpers and derivations.js, wherever it is listed", async () => {
    const derived = { ...theme, colors: { ...theme["colors"], brand: { ladder: "#6d28d9" } } };
    const r = (await build(derived as never, { prefix: "df", content: [], adapters: [{ use: "css", name: "widget", shadow: "isolated", prefix: "widget" }, { use: "css", name: "page" }] } as never, { adapters: { css } } as never)) as R;
    const has = (n: string): boolean[] => ["index.js", "derivations.js"].map((f) => f in r["outputs"][n]);
    expect([has("widget"), has("page")]).toEqual([[false, false], [true, true]]);
  });
});
