// The CSS adapter prints the utility rules: each band's `utilities` layer and `refract.env.utilities`, in the model's order, always in theme.css.
import { readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { ref } from "@refractkit/core";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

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

  it("mixins and keep still warn", async () => {
    const { r } = await run({ ...PLAIN, utilities: { spacing: true, mixins: [], keep: [] } });
    expect(r.messages.filter((m) => m.code === "build.not-yet").map((m) => m.path)).toEqual(["utilities.mixins", "utilities.keep"]);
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
      const { r, sheet } = await run(theme);
      expect(r.messages.filter((m) => m.code.startsWith("css.") && m.level !== "note")).toEqual([]);
      const classes = new Set(r.model!.rules.filter((x) => x.owner.kind === "utility").map((x) => x.owner.name!.slice(3)));
      expect(new Set(printed(sheet).map((x) => x.name)).size).toBe(classes.size);
    }
  });
});
