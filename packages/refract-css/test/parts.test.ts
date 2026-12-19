// M1.T5.S8 (step 148): mode-dependent part declarations as generated variables on the carrier rule (ADR 0003 decision 5).
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { defineAdapter } from "@theme-registry/refract/adapter";
import type { Core, Message, Rule, ThemeModel } from "@theme-registry/refract/adapter";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { partDeclarations } from "../src/parts.ts";
import { printPartRule } from "../src/selectors.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
async function run(theme: R, prefix = "df", adapters: unknown[] = ["css"]): Promise<{ model: ThemeModel; core: Core; messages: Message[]; lines: (r: Rule) => string[] }> {
  let model: ThemeModel | undefined;
  let core: Core | undefined;
  const spy = defineAdapter({ ...css, print: (m, c, ctx) => ((model = m), (core = c), css.print(m, c, ctx)) });
  const r = await build(theme as never, { prefix, adapters } as never, { adapters: { css: spy } } as never);
  return { model: model!, core: core!, messages: r.messages, lines: (rule) => partDeclarations(rule, model!, core!, { core: core!, prefix, rootSize: 16 }) };
}
const BASE: R = { format: 2, modes: { density: ["comfortable", "compact"], tone: ["plain", "loud"] }, layout: { spacing: { sm: 8, xs: 4 } } };
const part = (m: ThemeModel, path: string, partName: string, has: (r: Rule) => boolean = () => true): Rule[] => m.rules.filter((r) => r.owner.kind === "part" && r.owner.path === path && r.part === partName && has(r));

describe("the extras golden (acceptance 1)", () => {
  it(".ex-card-header prints its padding-block variable where the declaration sits, then the declaration", async () => {
    const theme = (await import(pathToFileURL(golden("extras", "theme", "extras.ts")).href)).default as R;
    const { model, lines } = await run(theme, "ex", [{ use: "css", skip: ["keyframes", "animation", "transition"] }]);
    const header = part(model, "components.card", "header", (r) => Object.keys(r.condition).length === 0)[0]!;
    expect(lines(header)).toEqual([
      "padding-inline: var(--ex-card-pad);",
      "--_ex-card-header-padding-block: var(--ex-density-comfortable, var(--ex-layout-spacing-sm)) var(--ex-density-compact, var(--ex-layout-spacing-xs));",
      "padding-block: var(--_ex-card-header-padding-block);",
    ]);
    expect(model.rules.some((r) => r.condition.mode !== undefined)).toBe(false);
  });
});

describe("the forms (acceptance 2)", () => {
  const theme = (parts: R, extra: R = {}): R => ({ ...BASE, ...extra, components: { b: { parts } } });
  const root = async (parts: R, extra: R = {}, has: (r: Rule) => boolean = (r) => Object.keys(r.condition).length === 0) => {
    const x = await run(theme(parts, extra));
    expect(x.messages.filter((m) => m.level === "error")).toEqual([]);
    return { ...x, out: part(x.model, "components.b", "root", has).flatMap(x.lines) };
  };
  it("one mode with a base", async () => {
    expect((await root({ root: { css: { padding: "1px" }, when: [{ if: { mode: { density: "compact" } }, css: { padding: "2px" } }] } })).out).toEqual([
      "--_df-b-root-padding: var(--df-density-comfortable, 1px) var(--df-density-compact, 2px);",
      "padding: var(--_df-b-root-padding);",
    ]);
  });
  it("two modes nest in registry order; a combination cell beats a single-mode one", async () => {
    const r = await root({
      root: {
        css: { padding: "1px" },
        when: [
          { if: { mode: { density: "compact" } }, css: { padding: "2px" } },
          { if: { mode: { density: "compact", tone: "loud" } }, css: { padding: "3px" } },
        ],
      },
    });
    expect(r.out[0]).toBe("--_df-b-root-padding: var(--df-density-comfortable, var(--df-tone-plain, 1px) var(--df-tone-loud, 1px)) var(--df-density-compact, var(--df-tone-plain, 2px) var(--df-tone-loud, 3px));");
  });
  it("an on/off mode: on, then off", async () => {
    const r = await root({ root: { css: { padding: "1px" }, when: [{ if: { mode: { dense: true } }, css: { padding: "2px" } }] } }, { modes: { ...BASE["modes"], dense: { values: [true] } } });
    expect(r.out[0]).toBe("--_df-b-root-padding: var(--df-dense-on, 2px) var(--df-dense-off, 1px);");
  });
  it("no base: initial under the unlisted value and revert-layer on the reader (Q890), reported; every value listed: no base", async () => {
    const a = await root({ root: { when: [{ if: { mode: { density: "compact" } }, css: { padding: "2px" } }] } });
    expect(a.out).toEqual(["--_df-b-root-padding: var(--df-density-comfortable, initial) var(--df-density-compact, 2px);", "padding: var(--_df-b-root-padding, revert-layer);"]);
    expect(a.messages.map((m) => m.code)).toContain("cascade.mode-unlisted");
    const b = await root({ root: { when: [{ if: { mode: { density: "compact" } }, css: { padding: "2px" } }, { if: { mode: { density: "comfortable" } }, css: { padding: "1px" } }] } });
    expect(b.out[0]).toBe("--_df-b-root-padding: var(--df-density-comfortable, 1px) var(--df-density-compact, 2px);");
    expect(b.messages.map((m) => m.code)).not.toContain("cascade.mode-unlisted");
  });
  it("hover inside a mode: its own variable on the hover rule, reading the non-hover variable where the mode gives no hover value", async () => {
    const r = await root(
      { root: { css: { padding: "1px" }, when: [{ if: { mode: { density: "compact" } }, css: { padding: "2px" } }, { if: { mode: { density: "compact" }, state: "hover" }, css: { padding: "3px" } }] } },
      {},
      (x) => x.condition.state !== undefined,
    );
    expect(r.out).toEqual(["--_df-b-root-padding-hover: var(--df-density-comfortable, var(--_df-b-root-padding)) var(--df-density-compact, 3px);", "padding: var(--_df-b-root-padding-hover);"]);
  });
  it("at × mode and within × mode: declared on the carrier, named with its condition", async () => {
    const a = await root({ root: { when: [{ if: { at: "md" }, css: { padding: "1px" } }, { if: { at: "md", mode: { density: "compact" } }, css: { padding: "2px" } }] } }, { breakpoints: { md: 768 } }, (x) => x.condition.at !== undefined);
    expect(a.out).toEqual(["--_df-b-root-padding-md: var(--df-density-comfortable, 1px) var(--df-density-compact, 2px);", "padding: var(--_df-b-root-padding-md);"]);
    const x = await run(theme({ root: {}, icon: { when: [{ if: { within: { part: "root", state: "hover" }, mode: { density: "compact" } }, css: { padding: "2px" } }] } }));
    const icon = part(x.model, "components.b", "icon")[0]!;
    expect(x.lines(icon)[0]).toBe("--_df-b-icon-padding-within-root-hover: var(--df-density-comfortable, initial) var(--df-density-compact, 2px);");
    expect(printPartRule(icon, x.model.context, "df")![0]!.selector).toBe(":where(.df-b:hover) .df-b-icon");
  });
  it("Q891: an unlisted value under a condition reads what the part sets below: the base value, or the base variable when it varies", async () => {
    const a = await root({ root: { css: { padding: "1px" }, when: [{ if: { at: "md", mode: { density: "compact" } }, css: { padding: "2px" } }] } }, { breakpoints: { md: 768 } }, (x) => x.condition.at !== undefined);
    expect(a.out).toEqual(["--_df-b-root-padding-md: var(--df-density-comfortable, 1px) var(--df-density-compact, 2px);", "padding: var(--_df-b-root-padding-md);"]);
    expect(a.messages.map((m) => m.code)).not.toContain("cascade.mode-unlisted");
    const b = await root({ root: { css: { padding: "1px" }, when: [{ if: { mode: { tone: "loud" } }, css: { padding: "5px" } }, { if: { at: "md", mode: { density: "compact" } }, css: { padding: "2px" } }] } }, { breakpoints: { md: 768 } }, (x) => x.condition.at !== undefined);
    expect(b.out[0]).toBe("--_df-b-root-padding-md: var(--df-density-comfortable, var(--_df-b-root-padding)) var(--df-density-compact, 2px);");
    const c = await root({ root: { css: { padding: "1px" }, when: [{ if: { mode: { density: "compact" }, state: "hover" }, css: { padding: "3px" } }] } }, {}, (x) => x.condition.state !== undefined);
    expect(c.out[0]).toBe("--_df-b-root-padding-hover: var(--df-density-comfortable, 1px) var(--df-density-compact, 3px);");
  });
  it("an unlisted value below propagates: the carrier above is unlisted too", async () => {
    const r = await root({ root: { when: [{ if: { mode: { tone: "loud" } }, css: { padding: "5px" } }, { if: { at: "md", mode: { density: "compact" } }, css: { padding: "2px" } }] } }, { breakpoints: { md: 768 } }, (x) => x.condition.at !== undefined);
    expect(r.out[1]).toBe("padding: var(--_df-b-root-padding-md, revert-layer);");
  });
  it("pairs keep declaration order (a shorthand before its longhand)", async () => {
    const r = await root({ root: { css: { padding: "1px", paddingInline: "4px" }, when: [{ if: { mode: { density: "compact" } }, css: { paddingInline: "2px" } }, { if: { mode: { tone: "loud" } }, css: { padding: "8px" } }] } });
    expect(r.out.filter((l) => !l.startsWith("--"))).toEqual(["padding: var(--_df-b-root-padding);", "padding-inline: var(--_df-b-root-padding-inline);"]);
  });
  it("Q892: two generated names that clash on one part are an error", async () => {
    const x = await run(theme({ root: { vars: { padding: "4px" }, css: { padding: "1px" }, when: [{ if: { mode: { density: "compact" } }, vars: { padding: "2px" }, css: { padding: "3px" } }] } }));
    expect(x.messages.map((m) => m.code)).toContain("cascade.mode-name-clash");
  });
  it("a part setting a mixin's variable prints the mixin's name", async () => {
    const x = await run({ ...BASE, components: { mixins: { box: { vars: { line: "1px" }, css: { borderWidth: { local: "line" } } } }, b: { use: ["components.mixins.box"], vars: { "components.mixins.box.line": "5px" }, when: [{ if: { mode: { density: "compact" } }, vars: { "components.mixins.box.line": "3px" } }] } } });
    expect(x.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
    const lines = part(x.model, "components.b", "root", (r) => Object.keys(r.condition).length === 0).flatMap(x.lines);
    expect(lines.join("\n")).toMatch(/--_df-b-root-box-line: var\(--df-density-comfortable, 5px\) var\(--df-density-compact, 3px\);\n--df-[a-z-]*mixins-box-line: var\(--_df-b-root-[a-z-]*line\);/);
  });
  it("a mixin's moded entry is not built yet, and leaves model.rules", async () => {
    const x = await run({ ...BASE, borders: { mixins: { box: { css: { padding: "1px" }, when: [{ if: { mode: { density: "compact" } }, css: { padding: "2px" } }] } } }, components: { b: { parts: { root: { use: ["borders.mixins.box"] } } } } });
    expect(x.messages.map((m) => m.code)).toContain("build.not-yet");
    expect(x.model.rules.some((r) => r.condition.mode !== undefined)).toBe(false);
  });
  it("a moded component variable", async () => {
    const r = await root({ root: { vars: { pad: "4px" }, when: [{ if: { mode: { density: "compact" } }, vars: { pad: "2px" } }] } });
    expect(r.out).toEqual(["--_df-b-root-pad: var(--df-density-comfortable, 4px) var(--df-density-compact, 2px);", "--df-b-pad: var(--_df-b-root-pad);"]);
  });
  it("the expression report names the parts", async () => {
    const r = await root({ root: { css: { padding: "1px" }, when: [{ if: { mode: { density: "compact" } }, css: { padding: "2px" } }] } });
    expect(r.messages.find((m) => m.code === "cascade.mode-expression")?.problem).toContain("components.b.root");
  });
});

describe("the examples (acceptance 3)", () => {
  const dir = [process.env["REFRACT_EXAMPLES_DIR"], join(__dirname, "../../../../../notes/scratch/subsystem-examples")].find((c) => c !== undefined && existsSync(join(c, "components")));
  const suite = dir ? describe : describe.skip;
  const files = dir ? ["components", "states", "modes"].flatMap((d) => readdirSync(join(dir, d)).filter((f) => /^\d\d-.*\.ts$/.test(f)).map((f) => `${d}/${f}`)) : [];
  const counts = { files: 0, varying: 0, moded: 0, lines: 0 };
  suite("every moded part rule becomes a variable; the lines print", () => {
    it.each(files)("%s", async (rel) => {
      const t = ((await import(/* @vite-ignore */ pathToFileURL(join(dir!, rel)).href)) as R)["default"];
      const x = await run(structuredClone(t), "df", [{ use: "css", skip: ["keyframes", "animation", "transition"] }]);
      if (x.model === undefined) return;
      counts.files++;
      for (const r of x.model.rules.filter((r) => r.owner.kind === "part")) {
        if (r.condition.mode !== undefined) counts.moded++;
        counts.varying += r.varying?.length ?? 0;
        counts.lines += x.lines(r).length;
      }
    });
    it("counts", () => {
      console.log("148 counts", JSON.stringify(counts));
      expect(counts.moded).toBe(0);
    });
  });
});
