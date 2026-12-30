// The CSS adapter prints the utility rules: each band's `utilities` layer and `refract.env.utilities`, in the model's order, always in theme.css.
import { readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { ref } from "@refractkit/core";
import { golden } from "@theme-registry/theme-fixtures";
import { css, selector } from "../src/index.ts";
import { parseSheets, resolve } from "./cascade.ts";
import type { El } from "./cascade.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (theme: R, adapters: object[] = [{ use: "css" }], options: R = {}) => {
  const r = await build(structuredClone(theme) as never, { prefix: "df", adapters } as never, { adapters: { css }, ...options } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const files = (r.outputs["css"] ?? {}) as Record<string, string>;
  return { r, files, sheet: files["theme.css"]! };
};
const worked = async (): Promise<R> => ((await import(pathToFileURL(golden("utilities", "theme", "utilities.ts")).href)) as { default: R }).default;
const expected = (file: string): string => readFileSync(golden("utilities", "expected", file), "utf8");

/** Every class rule of the sheet's utility layers, in print order: the layer, the at-rules around it, the class as the selector spells it. */
const printed = (sheet: string): { layer: string; at: string[]; name: string }[] => {
  const out: { layer: string; at: string[]; name: string }[] = [];
  postcss.parse(sheet).walkRules((rule) => {
    const at: string[] = [];
    let layer = "";
    for (let p = rule.parent as postcss.AtRule | undefined; p !== undefined && p.type === "atrule"; p = p.parent as postcss.AtRule | undefined) {
      if (p.name === "layer") layer = p.params;
      else at.unshift(`@${p.name} ${p.params}`);
    }
    if (layer.endsWith(".utilities")) out.push({ layer, at, name: /\.df-((?:\\.|[\w-])+)/.exec(rule.selector)![1]!.replace(/\\/g, "") });
  });
  return out;
};

const PLAIN: R = { colors: { ink: "#0e1117" }, layout: { spacing: { md: 16 } }, components: { button: { css: { padding: ref("layout.spacing.md") } } } };

describe("the utilities golden", () => {
  it.each([["theme.css", {}], ["theme.min.css", { minify: true }]])("%s is what the build prints", async (file, extra) => {
    const { r, sheet } = await run(await worked(), [{ use: "css", ...extra }]);
    expect(r.messages.filter((m) => m.level !== "note")).toEqual([]);
    expect(sheet).toBe(expected(file));
  });

  it("p-md prints before px-lg in one layer, md: before lg:, an env class in refract.env.utilities, the other prefix kinds in their band", async () => {
    const rules = printed((await run(await worked())).sheet);
    const at = (name: string): number => rules.findIndex((x) => x.name === name);
    const layer = (name: string): string | undefined => rules[at(name)]?.layer;
    expect(at("p-md")).toBeGreaterThanOrEqual(0);
    expect(at("p-md")).toBeLessThan(at("px-lg"));
    expect([layer("p-md"), layer("px-lg")]).toEqual(["refract.base.utilities", "refract.base.utilities"]);
    expect(at("md:p-md")).toBeLessThan(at("lg:p-md"));
    expect(at("md:px-md")).toBeLessThan(at("lg:px-md"));
    expect(layer("reduced-motion:opacity-faint")).toBe("refract.env.utilities");
    expect(layer("disabled:bg-ink")).toBe("refract.invalid-disabled.utilities");
    // direction beats every width, in both properties; print: sits between
    for (const short of ["p", "px"]) expect(at(`lg:${short}-md`), short).toBeLessThan(at(`rtl:${short}-md`));
    expect(at("print:text-lg")).toBeLessThan(at("rtl:p-md"));
    expect(layer("hover:bg-ink")).toBe("refract.interactive.utilities");
    expect(layer("group-hover:bg-ink")).toBe("refract.interactive.utilities");
    for (const name of ["data-state=open:bg-ink", "aria-busy:bg-ink", "dark:bg-ink", "size=md:bg-ink", "@card/md:p-md", "print:text-lg", "rtl:p-md"]) expect(layer(name), name).toBe("refract.base.utilities");
  });

  it("neighbours under one at-rule share its block; the printed order of the classes is the model's, layer by layer", async () => {
    const { r, sheet } = await run(await worked());
    const rules = printed(sheet);
    expect(sheet.match(/@media \(width >= 1024px\)/g)).toHaveLength(1);
    for (const layer of new Set(rules.map((x) => x.layer))) {
      // a bound mode's class is there twice (the attribute, then the media query): the first counts
      const names = [...new Set(rules.filter((x) => x.layer === layer).map((x) => x.name))];
      const of = new Set(names);
      expect(names).toEqual(r.model!.rules.filter((x) => x.owner.kind === "utility" && of.has(x.owner.name!.slice(3))).map((x) => x.owner.name!.slice(3)));
    }
    expect(new Set(rules.map((x) => x.name)).size).toBe(r.model!.rules.filter((x) => x.owner.kind === "utility").length);
  });
});

describe("blocks neighbours share", () => {
  it("hover classes share one hover media block, and a bound mode's media copies one block after its attribute copies", async () => {
    const { sheet } = await run(await worked());
    expect(sheet.match(/@media \(hover: hover\)/g)).toHaveLength(1);
    expect(sheet.match(/\.df-dark\\:bg-[a-z]+:where\(:root/g)!.length).toBeGreaterThan(1);
    const utilities = sheet.slice(sheet.indexOf("@layer refract.base.utilities {"));
    expect(utilities.match(/@media \(prefers-color-scheme: dark\)/g)).toHaveLength(1);
    expect(utilities.lastIndexOf(':bg-transparent:where([data-df-theme="dark"]')).toBeLessThan(utilities.indexOf("@media (prefers-color-scheme: dark)"));
  });

  it("a component's own hover rules keep a block each, one called utilities too", async () => {
    const part = { css: { color: "red" }, states: { hover: { css: { color: "blue" } } } };
    const { sheet } = await run({ components: { utilities: { parts: { root: part, icon: part } } } });
    expect(sheet.match(/@media \(hover: hover\)/g)).toHaveLength(2);
  });

  it("printing the attribute copies before the media copies changes no winner: every pair of classes, root attribute absent or set, a section inside, both schemes", async () => {
    const theme = {
      colors: { ink: ["#0e1117", "#f3f4f6"], surface: ["#ffffff", "#0b1020"] },
      utilities: { colors: { include: { properties: ["backgroundColor"] }, modes: ["dark"] } },
      components: { hero: { sets: { theme: "dark" } } },
    };
    const { r, sheet } = await run(theme);
    const rules = r.model!.rules.filter((x) => x.owner.kind === "utility" && x.condition.mode !== undefined);
    // the same classes in the other order: each rule's attribute copy and media copy together, in the model's order
    const apart = rules
      .flatMap((x) => selector(x, r.model!, { surfaceSubjects: () => ({}) as never }, { prefix: "df" })!.map((p) => `${p.wrappers.map((w) => `${w} {`).join("")}${p.selector} { background-color: ${x.owner.name}; }${"}".repeat(p.wrappers.length)}`))
      .join("\n");
    // the resolver reads custom properties and unescaped class names; a class's value is its own name, so the winner can be read
    let n = 0;
    const together = sheet.slice(sheet.indexOf("@layer refract.base.utilities {")).replace(/(\.df-((?:\\.|[\w-])+):where[^{]*\{\s*)background-color: [^;]*;/g, (_m, head: string, name: string) => (n++, `${head}--bg: df-${name.replace(/\\/g, "")};`));
    expect(n).toBe(2 * rules.length);
    const plain = (s: string): string => s.replace(/\\./g, "_");
    const before = parseSheets(plain(apart.replaceAll("background-color:", "--bg:")));
    const after = parseSheets(plain(together));
    const names = rules.map((x) => plain(x.owner.selector!).slice(1));
    const schemes = [[], ["(prefers-color-scheme: dark)"]];
    const attrs: Record<string, string>[] = [{}, { "data-df-theme": "light" }, { "data-df-theme": "dark" }];
    const winners = new Set<string>();
    for (const a of names)
      for (const b of names) {
        if (a === b) continue;
        const el: El = { attrs: {}, classes: [a, b] };
        for (const media of schemes)
          for (const root of attrs)
            for (const section of [...attrs.map((x): El => ({ attrs: x })), { attrs: {}, classes: ["df-hero"] }]) {
              const chain = [{ attrs: root }, section, el];
              const [was, is] = [before, after].map((s) => resolve(s, chain, { media }).get("--bg"));
              expect(is, JSON.stringify({ a, b, media, root, section })).toBe(was);
              winners.add(String(is));
            }
      }
    // the walk is not vacuous: nothing matches somewhere, and more than one class wins
    expect(winners.has("undefined")).toBe(true);
    expect(winners.size).toBeGreaterThan(2);
  });
});

describe("utilities and the instance's options", () => {
  it("utilities: true prints, with no warning; the rest of the sheet is the theme's without the key", async () => {
    const { r, sheet } = await run({ ...PLAIN, utilities: true });
    expect(r.messages.filter((m) => m.level !== "note")).toEqual([]);
    expect(sheet).toContain(".df-p-md {");
    const without = (await run(PLAIN)).sheet;
    const root = postcss.parse(sheet);
    root.walkAtRules("layer", (a) => { if (a.nodes !== undefined && a.params.endsWith(".utilities")) a.remove(); });
    expect(root.toString().replace(/\s+/g, "")).toBe(without.replace(/\s+/g, ""));
  });

  it("files: \"components\" keeps every utility in theme.css", async () => {
    const theme = { ...PLAIN, utilities: true };
    const { files, sheet } = await run(theme, [{ use: "css", files: "components" }]);
    expect(printed(sheet)).toEqual(printed((await run(theme)).sheet));
    expect(files["components/button.css"]).toContain(".df-button");
    expect(files["components/button.css"]).not.toMatch(/\.df-p-md/);
  });

  it("skip: [\"utilities\"] prints none, with the skip's note and no warning", async () => {
    const { r, sheet } = await run({ ...PLAIN, utilities: true }, [{ use: "css", skip: ["utilities"] }]);
    expect(r.messages.filter((m) => m.level !== "note")).toEqual([]);
    expect(r.messages.map((m) => m.code)).toContain("adapter.skipped");
    expect(sheet).toBe((await run(PLAIN)).sheet);
  });

  it("mixins still warns; an empty keep is no keep: every class prints", async () => {
    const { r } = await run({ ...PLAIN, utilities: { spacing: true, mixins: [], keep: [] } });
    expect(r.messages.filter((m) => m.code === "build.not-yet").map((m) => m.path)).toEqual(["utilities.mixins"]);
    expect(r.summary!.classes).toBeUndefined();
  });

  it("tokens: used keeps a token only a printed utility reads, and leaves out one only an unprinted utility reads", async () => {
    const theme = { colors: { ink: "#111111", spare: "#222222" }, utilities: { colors: { include: { tokens: ["colors.ink"] } } } };
    const scan = { scan: { files: 1, vars: [] } };
    const app = async (extra: object) => (await build(theme as never, { prefix: "df", content: ["./src/**/*.css"], adapters: [{ use: "css", ...extra }] } as never, { adapters: { css }, ...scan } as never)).outputs["css"]!["theme.css"] as string;
    const used = await app({});
    expect(used).toContain("--df-color-ink:");
    expect(used).not.toContain("--df-color-spare");
    const skipped = await app({ skip: ["utilities"] });
    expect(skipped).not.toContain("--df-color-ink");
  });
});

describe("the utilities examples", () => {
  const dir = new URL("../../refract/test/fixtures/utilities/", import.meta.url);
  it.each(readdirSync(dir).filter((f) => f.endsWith(".ts")))("%s prints every class it lists, with nothing left out", async (name) => {
    const mod = (await import(new URL(name, dir).href)) as Record<string, R>;
    for (const theme of Object.values(mod)) {
      // `tokens: "all"`: without a scan `keep` would be the list of what prints
      const { r, sheet } = await run(theme, [{ use: "css", tokens: "all" }]);
      expect(r.messages.filter((m) => m.code.startsWith("css.") && m.level !== "note")).toEqual([]);
      const classes = new Set(r.model!.rules.filter((x) => x.owner.kind === "utility").map((x) => x.owner.name!.slice(3)));
      expect(new Set(printed(sheet).map((x) => x.name)).size).toBe(classes.size);
    }
  });
});
