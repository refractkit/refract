// The adapter of "Print a component's rules", assembled from the page's listings, prints what the page's `txt` blocks show, and stops (never prints wrong CSS) one step past its theme.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import ts from "typescript";
import * as kit from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { ref } from "@refractkit/core";

const page = (name: string): string => readFileSync(new URL(`../../../docs/adapters/custom/${name}.md`, import.meta.url), "utf8");
const blocks = (md: string, info: string): string[] => [...md.matchAll(/^```(\S.*)\n([\s\S]*?)^```$/gm)].filter((m) => m[1] === info).map((m) => m[2]!);
/** A listing as a function body: its imports removed, `export default` or `returns` returned. */
const load = (code: string, scope: Record<string, unknown>, returns = ""): unknown => {
  const body = code.replace(/^import .*$/gm, "").replace(/^export default /gm, "return ").replace(/^export /gm, "").replace(/ satisfies \w+;$/gm, ";");
  const js = ts.transpileModule(body, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  return new Function(...Object.keys(scope), `${js}\n${returns}`)(...Object.values(scope));
};

const md = page("print-rules");
const source = [...md.matchAll(/^```ts(?: continues)?\n([\s\S]*?)^```$/gm)].map((m) => m[1]!).join("\n");
const adapter = load(source, { ...kit }) as kit.Adapter;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const theme = (): any => load(blocks(md, "ts theme")[0]!, { ref });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const run = async (change: (t: any) => void = () => {}, printer: kit.Adapter = adapter) => {
  const t = theme();
  change(t);
  const result = await build({ format: 2, ...t }, { prefix: "acme", adapters: [{ use: "refract-classes", name: "classes" }] }, { adapters: { "refract-classes": printer } });
  const errors = result.messages.filter((m) => m.level === "error").map((m) => `error[${m.code}] ${m.path}: ${m.problem}; ${m.fix}`);
  return { css: String(result.outputs["classes"]?.["theme.css"] ?? ""), errors };
};
const flat = (text: string): string => text.split("\n").map((line) => line.trim()).join("\n").trim();

describe("the page on printing rules", () => {
  it("prints what its txt blocks show, and the two common mistakes give their messages", async () => {
    const shown = blocks(md, "txt").map((b) => b.trim());
    const messages = shown.filter((b) => b.startsWith("error["));
    const output = shown.filter((b) => !b.startsWith("error["));
    expect([output.length, messages.length]).toEqual([2, 2]);
    const { css, errors } = await run();
    expect(errors).toEqual([]);
    // each line of the selectors block is a selector on its own; the other blocks are runs of lines
    for (const block of output) for (const part of block.startsWith(".") ? block.split("\n") : [block]) expect(flat(css)).toContain(flat(part));
    const has = await run((t) => t.components.button.when.push({ if: { has: { state: "focusVisible" } }, css: { opacity: 1 } }));
    const variable = await run((t) => { t.components.button.css.borderColor = { var: "--line" }; });
    expect([...has.errors, ...variable.errors]).toEqual(messages);
  });

  const stops: [string, Parameters<typeof run>[0], string][] = [
    ["a token that changes with two modes", (t) => { t.colors.brand = ["#3b5bdb", "#99aaff"]; t.brands = { ocean: { colors: { brand: "#0369a1" } } }; }, "colors.brand changes with theme and brand"],
    ["a member the theme adds to a state", (t) => { t.states = { disabled: [{ class: "is-disabled" }] }; }, "the theme gives the state disabled members of its own"],
    ["a brand with a file of its own", (t) => { t.brands = { lake: { route: "island", colors: { brand: "#115e59" } } }; }, "prints no file of its own for the brand lake"],
    ["an on/off mode", (t) => { t.layout.gutters = { base: 16, modes: { dense: { true: 8 } } }; }, "no on/off mode"],
  ];
  it.each(stops)("stops at %s", async (_name, change, message) => {
    const { css, errors } = await run(change);
    expect(css).toBe("");
    expect(errors.join("\n")).toContain(message);
  });

  it("the brand file of the contract writes one value, and stops at a brand's value for each mode", async () => {
    const brandFile = load(blocks(page("contract"), "ts").find((b) => b.includes("brandFile"))!, {}, "return brandFile;") as (...a: unknown[]) => string;
    let file = "";
    const printer = kit.defineAdapter({
      name: "brands",
      capabilities: { kinds: ["color", "length", "number", "string"], cascade: "tokens" },
      print(model, _core, ctx) {
        if (ctx.brand !== undefined) file = brandFile(model, ctx.brand, "data-acme-brand", (path: string) => [`${path};`]);
        return [];
      },
    });
    const island = (brand: unknown) => (t: { brands?: unknown }) => { t.brands = { lake: { route: "island", colors: { brand } } }; };
    expect((await run(island("#115e59"), printer)).errors).toEqual([]);
    expect(file).toBe('@layer refract.scopes.d1 {\n  [data-acme-brand="lake"] {\n    colors.brand;\n  }\n}\n');
    expect((await run(island(["#115e59", "#99f6e4"]), printer)).errors.join("\n")).toContain("the brand lake changes colors.brand, which has a value for each mode");
  });
});
