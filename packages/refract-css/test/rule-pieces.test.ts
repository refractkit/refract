// The rules as data (step 171): theme.css's rules, the component files and the keyframes rebuilt from the pieces alone are the adapter's own text, and a part's piece says what a mixin needs.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { kebab } from "@refractkit/core/adapter";
import { golden } from "@theme-registry/theme-fixtures";
import { emitFor, layerStatement, layerText, printKeyframes, printRulePieces, rulePieces, selector, selectorItems, tokenBlockAndKeyframes } from "@refractkit/css-print";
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

/** The class itself, not one that starts with it. */
const own = (name: string): RegExp => new RegExp(`\\.${name}(?![\\w-])`);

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
      for (const s of p.sharedBy === undefined ? p.selectors : []) expect(s, p.source).toMatch(own(p.part!.className));
    }
    const icon = parts.filter((p) => p.part!.otherParts.length > 0);
    expect(icon.map((p) => [p.part!.part, p.part!.otherParts, p.part!.condition.within !== undefined])).toContainEqual(["icon", ["button.root"], true]);
    const shared = parts.filter((p) => p.sharedBy !== undefined);
    expect(shared.length).toBeGreaterThan(0);
    for (const p of shared) {
      expect([...new Set(p.sharedBy!.flatMap((x) => x.selectors))].sort(), p.source).toEqual([...p.selectors].sort());
      for (const x of p.sharedBy!) for (const s of x.selectors) expect(s).toMatch(own(x.part.className));
    }
  });

  /** Relational rules, an important value, an alias state on a part with a disabled entry, a container, a global, a keyframes token. */
  const RELATED: Case = {
    name: "related",
    config: { prefix: "df" },
    theme: {
      format: 2,
      containers: { card: { sizes: { sm: "280px" } } },
      globals: { reset: true, elements: { a: { css: { color: "red" } } } },
      states: { engaged: { members: [{ state: "hover" }, { state: "focusVisible" }] } },
      components: {
        box: {
          axes: { kind: ["soft", "loud"] },
          parts: {
            root: {
              css: { color: "red !important" },
              when: [
                { if: { has: { part: "icon", state: "checked" } }, css: { color: "blue" } },
                { if: { state: "engaged" }, css: { color: "green" } },
                { if: { state: "disabled" }, css: { opacity: "0.5" } },
              ],
            },
            icon: {
              css: { width: "6px" },
              when: [
                { if: { within: { part: "root", axis: { kind: "soft" } } }, css: { width: "8px" } },
                { if: { within: { part: "root", has: { part: "mark", state: "checked" } } }, css: { width: "9px" } },
              ],
            },
            mark: {},
          },
        },
      },
    },
  };
  const related = async (variant: R = {}): Promise<{ call: Parameters<typeof css.print>; pieces: readonly RulePiece[] }> => {
    const { call } = await printed(RELATED, variant);
    return { call, pieces: rulePieces(...call).pieces };
  };

  it("a piece says what it is, what its part's rule reads and whether a value is important", async () => {
    const { pieces } = await related();
    expect([...new Set(pieces.map((p) => p.kind))].sort()).toEqual(["container", "global", "part", "reset"]);
    const of = (part: string, text: string): RulePiece => pieces.find((p) => p.part?.part === part && p.selectors.join().includes(text))!;
    expect(of("root", ":has(").part!.otherParts).toEqual(["box.icon"]);
    expect(of("icon", ":has(").part!.otherParts).toEqual(["box.root", "box.mark"]);
    const base = pieces.find((p) => p.part?.part === "root" && Object.keys(p.part.condition).length === 0)!;
    expect(base.declarations).toEqual([{ property: "color", value: "red", important: true }]);
    expect(printRulePieces([base]).text).toContain("color: red !important;");
  });

  it("a part's selector is written again from its piece, also with the axis taken out", async () => {
    const { call, pieces } = await related();
    const [model, core] = call;
    const again = (p: RulePiece, condition: R): string[] => {
      const { component, part, read, negatesDisabled } = p.part!;
      const rule = { owner: { kind: "part", path: `components.${component}` }, part, condition, declarations: [], source: "", read, negatesDisabled };
      return selector(rule as never, model, core, { prefix: "df" })!.filter((s) => s.wrappers.join() === p.wrappers.join()).flatMap((s) => selectorItems(s.selector));
    };
    const parts = pieces.filter((p) => p.kind === "part");
    expect(parts.length).toBeGreaterThan(6);
    for (const p of parts) expect(again(p, p.part!.condition), p.source).toEqual(p.selectors);
    const soft = parts.find((p) => p.part!.condition.within?.axis !== undefined)!;
    const { axis: _axis, ...within } = soft.part!.condition.within!;
    expect(again(soft, { ...soft.part!.condition, within }).join()).not.toContain("kind");
  });

  it("a rewrite reaches every value, selector, at-rule and comment, and changes nothing of what is grouped", async () => {
    const [worked] = await cases();
    const [model, core, ctx] = (await printed(worked!, { readable: true })).call;
    const { pieces } = rulePieces(model, core, ctx, { readable: true });
    const plain = printRulePieces(pieces).text;
    const mark = (s: string): string => `«${s}»`;
    const marked = printRulePieces(pieces, { rewrite: { value: mark, selector: mark, atRule: mark, note: mark } }).text;
    expect(marked.replace(/[«»]/g, "")).toBe(plain);
    for (const line of marked.split("\n").map((l) => l.trim())) {
      if (line === "" || line === "}" || line.startsWith("@layer")) continue;
      expect(line).toMatch(/^«.*»,?$|^«.*» \{$|^[\w-]+: «.*»( !important)?;(« \/\*.*\*\/»)?$/);
    }
    expect(marked).toMatch(/;« \/\*/);
    const frames = printKeyframes({ name: "k", stops: [{ selector: "from", declarations: [{ property: "opacity", value: "0" }] }] } as never, 0, emitFor(false), { value: mark });
    expect(frames).toContain("opacity: «0»;");
  });
});
