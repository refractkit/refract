// The rules as data (step 171): theme.css's rules, the component files and the keyframes rebuilt from the pieces alone are the adapter's own text, and a part's piece says what a mixin needs.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { kebab } from "@refractkit/core/adapter";
import { golden } from "@theme-registry/theme-fixtures";
import { emitFor, layerStatement, layerText, printKeyframes, printRulePieces, rulePieces, tokenBlockAndKeyframes } from "@refractkit/css-print";
import type { RulePiece } from "@refractkit/css-print";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;

interface Case {
  name: string;
  theme: R;
  config: R;
  more?: R;
}
/** The goldens (the conformance fixtures are out of reach: conformance depends on this package). */
async function cases(): Promise<Case[]> {
  const worked = await load("theme", "theme.ts");
  const themes = [{ name: "diffract", theme: worked }, { name: "blue", theme: await load("theme", "brand-blue.ts"), route: "island" }];
  const out: Case[] = [{ name: "worked", theme: worked, config: { prefix: "df", themes }, more: { theme: "diffract" } }, { name: "worked alone", theme: worked, config: { prefix: "df" } }];
  for (const [name, prefix] of [["extras", "ex"], ["structures", "st"], ["harmony", "hm"], ["utilities", "df"]] as const) out.push({ name, theme: { format: 2, ...(await load(name, "theme", `${name}.ts`)) }, config: { prefix } });
  return out;
}

const VARIANTS: readonly R[] = [{}, { minify: true }, { forcedColors: true }, { forcedColors: true, files: "components" }, { readable: true }];

/** The build's files and what the adapter was called with. */
async function printed(c: Case, variant: R): Promise<{ files: Record<string, string>; call: Parameters<typeof css.print> }> {
  let call: Parameters<typeof css.print> | undefined;
  const spy = { ...css, print: (...a: Parameters<typeof css.print>) => ((a[2].brand === undefined && (call = a)), css.print(...a)) };
  const r = await build(c.theme as never, { ...c.config, adapters: [{ use: "css", ...variant }] } as never, { adapters: { css: spy }, ...c.more } as never);
  expect(r.messages.filter((m) => m.level === "error"), c.name).toEqual([]);
  return { files: r.outputs["css"] as Record<string, string>, call: call! };
}

describe("theme.css from the pieces", () => {
  for (const variant of VARIANTS)
    it(`is the adapter's text for every golden ${JSON.stringify(variant)}`, async () => {
      let rules = 0;
      for (const c of await cases()) {
        const { files, call } = await printed(c, variant);
        const [model, core, ctx] = call;
        const min = variant["minify"] === true;
        const split = variant["files"] === "components";
        const readable = variant["readable"] === true;
        const deepest = (model.scopes ?? []).reduce((d, x) => Math.max(d, x.deepest), 1);
        const all = rulePieces(model, core, { ...ctx, report: () => {} }, { deepest, split, readable });
        rules += all.pieces.length;
        // data and nothing else: a copy that went through JSON prints the same
        const pieces = JSON.parse(JSON.stringify(all.pieces)) as RulePiece[];
        const tokens = tokenBlockAndKeyframes(model, core, ctx.prefix, ctx.rootSize, { min, readable });
        const out = emitFor(min);
        const head = `${layerStatement(deepest, min)}${min ? "" : "\n\n"}`;
        const own = printRulePieces(split ? pieces.filter((p) => p.part === undefined) : pieces, { deepest, min }).text;
        const sheet = files["theme.css"]!;
        // the token layer: the custom properties, then the keyframes as the layer's last blocks
        expect(tokens.text, c.name).not.toContain("@keyframes");
        const frames = tokens.keyframes.map((k) => printKeyframes(k, 1, out));
        const bare = tokens.text === "" ? [] : [tokens.text.slice(tokens.text.indexOf("{") + 1, tokens.text.lastIndexOf("}")).replace(/^\n|\n$/g, "")];
        expect(sheet, c.name).toBe(`${head}${layerText(out, "refract.tokens", [...bare, ...frames])}${own === "" ? "" : `${min ? "" : "\n"}${own}`}`);
        for (const name of all.components) expect(files[`components/${kebab(name)}.css`], `${c.name} ${name}`).toBe(`${head}${printRulePieces(pieces.filter((p) => p.part?.component === name), { deepest, min }).text}`);
      }
      expect(rules).toBeGreaterThan(200);
    });

  it("a part's piece names the other parts its selectors read, and a shared fix says whose selectors are whose", async () => {
    const [worked] = await cases();
    const [model, core, ctx] = (await printed(worked!, { forcedColors: true })).call;
    const { pieces } = rulePieces(model, core, ctx);
    const parts = pieces.filter((p) => p.kind === "part");
    for (const p of parts) {
      for (const other of p.part!.otherParts) {
        const anchor = `.df-${other.replace(".root", "").replace(".", "-")}`;
        expect(p.selectors.join(), p.source).toContain(anchor);
      }
      expect(p.owner).toBe(p.part!.component);
      for (const s of p.sharedBy === undefined ? p.selectors : []) expect(s, p.source).toContain(`.${p.part!.className}`);
    }
    const icon = parts.filter((p) => p.part!.otherParts.length > 0);
    expect(icon.map((p) => [p.part!.part, p.part!.otherParts, p.part!.condition.within !== undefined])).toContainEqual(["icon", ["button.root"], true]);
    const shared = parts.filter((p) => p.sharedBy !== undefined);
    expect(shared.length).toBeGreaterThan(0);
    for (const p of shared) {
      expect([...new Set(p.sharedBy!.flatMap((x) => x.selectors))].sort(), p.source).toEqual([...p.selectors].sort());
      for (const x of p.sharedBy!) for (const s of x.selectors) expect(s).toContain(`.${x.part.className}`);
    }
  });

  it("a rewrite changes what is written and not what is grouped", async () => {
    const [worked] = await cases();
    const [model, core, ctx] = (await printed(worked!, {})).call;
    const { pieces } = rulePieces(model, core, ctx);
    const plain = printRulePieces(pieces).text;
    const marked = printRulePieces(pieces, { rewrite: { value: (v) => `«${v}»`, selector: (s) => `«${s}»`, atRule: (a) => `«${a}»` } }).text;
    expect(marked.replace(/[«»]/g, "")).toBe(plain);
    expect(marked).toContain("«@media (hover: hover)»");
  });
});
