// Step 106b: the `plain` adapter of "Write an adapter" (its last listing) with the reader of "Test it" passes the default fixtures, as the two pages claim. Both are read from the pages, so the pages cannot drift.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import ts from "typescript";
import { defineAdapter, isColor, isLength, isNumber, isString } from "@refractkit/core/adapter";
import Color from "colorjs.io";
import { factsTheme, lines, nativeValue, resolveConformance, resolveLines, runTokenConformance } from "../src/index.ts";
import type { AdapterUnderTest, Fixture, NativeShadow, PartContext, Read, ReadEnv, ReadValue, ResolveOptions, StyleReader } from "../src/index.ts";
import { scalar } from "../src/readers.ts";
import { readStub, stub } from "./resolve-stub.ts";

const page = (name: string): string => readFileSync(new URL(`../../../docs/adapters/custom/${name}.md`, import.meta.url), "utf8");
const blocks = (md: string): string[] => [...md.matchAll(/```ts\n([\s\S]*?)```/g)].map((m) => m[1]!);
/** A listing as a function body: its imports and exports removed, the named value returned. */
const load = (code: string, returns: string, scope: Record<string, unknown>): unknown => {
  const body = code.replace(/^import .*$/gm, "").replace(/^export default .*$/gm, "").replace(/^export /gm, "").replace(/^describeConformance\(.*$/gm, "");
  const js = ts.transpileModule(body, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  return new Function(...Object.keys(scope), `${js}\nreturn ${returns};`)(...Object.values(scope));
};

describe("step 106b: the walkthrough adapter and the test page's reader", () => {
  const adapterSource = blocks(page("write-an-adapter")).find((b) => b.includes("brands/${ctx.brand}"))!;
  const readerSource = blocks(page("test-it")).find((b) => b.includes("// test/plain.test.ts"))!;
  it("the last listing of the walkthrough prints t.when, and with the reader of the test page passes every default fixture", async () => {
    expect(adapterSource).toContain("...t.when.map(");
    const plain = load(adapterSource, "plain", { defineAdapter, isColor, isLength, isNumber, isString }) as AdapterUnderTest;
    const read = load(readerSource, "read", { scalar }) as Read;
    const r = await runTokenConformance({ adapter: plain, read });
    expect(lines(r)).toEqual([]);
    expect(r.counts["when"]).toBe(20); // the fluid fixture's width entry, ink's dark and mg's compact at md (166), 11, and follow's md and echo's sm and md (step 110, and mg's md and mf's two combinations at md, 110b)
  }, 60_000);
  it("the same adapter without the t.when line fails the responsive fixture (the diff of the walkthrough is needed)", async () => {
    const plain = load(adapterSource.replace(/^.*\.\.\.t\.when\.map.*$/m, ""), "plain", { defineAdapter, isColor, isLength, isNumber, isString }) as AdapterUnderTest;
    const r = await runTokenConformance({ adapter: plain, read: load(readerSource, "read", { scalar }) as Read });
    expect(r.failures.filter((f) => f.check === "when").length).toBe(28);
  }, 60_000);
});

describe("the resolve form's section of the README", () => {
  /** The type errors of a listing, checked as a test file of an adapter's repo: `../src/index.ts` is `adapterSource`, the package its own source. */
  const typeErrors = (listing: string, adapterSource: string): string[] => {
    const at = (p: string): string => fileURLToPath(new URL(p, import.meta.url));
    const files: Record<string, string> = { [at("./readme/test/resolve.test.ts")]: listing, [at("./readme/src/index.ts")]: adapterSource };
    const options: ts.CompilerOptions = {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, strict: true, noEmit: true, skipLibCheck: true, allowImportingTsExtensions: true, types: ["node"],
      paths: { "@refractkit/conformance": [at("../src/index.ts")] },
    };
    const host = ts.createCompilerHost(options);
    const [exists, read, source, dir] = [host.fileExists, host.readFile, host.getSourceFile, host.directoryExists];
    host.fileExists = (f) => f in files || exists.call(host, f);
    host.readFile = (f) => files[f] ?? read.call(host, f);
    host.directoryExists = (d) => Object.keys(files).some((f) => f.startsWith(`${d}/`)) || (dir?.call(host, d) ?? true);
    host.getSourceFile = (f, o, ...rest) => (f in files ? ts.createSourceFile(f, files[f]!, o) : source.call(host, f, o, ...rest));
    return ts.getPreEmitDiagnostics(ts.createProgram(Object.keys(files), options, host)).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
  };
  const listing = blocks(readFileSync(new URL("../README.md", import.meta.url), "utf8")).find((b) => b.includes("resolveConformance({"))!;
  const adapterSource = `import type { AdapterUnderTest, NativeShadow, PartContext } from "@refractkit/conformance";
export declare const myNativeAdapter: AdapterUnderTest;
export declare const styleOf: (doc: unknown, part: string, context: PartContext) => Record<string, string | number | NativeShadow[]>;`;
  it("its listing type-checks, and a wrong option in it does not", () => {
    expect(typeErrors(listing, adapterSource)).toEqual([]);
    expect(typeErrors(listing.replace("drops: [", "drops: [1, "), adapterSource).join("\n")).toMatch(/not assignable to type/);
  }, 60_000);

  it("its listing, run on the stub's styles as native numbers and strings, passes; with a wrong number it fails", async () => {
    const hexes = new Map<string, string>();
    const hex = (text: string): string => { if (!hexes.has(text)) hexes.set(text, new Color(text).to("srgb").toGamut({ space: "srgb", method: "clip" }).toString({ format: "hex", collapse: false })); return hexes.get(text)!; };
    // what React Native holds: points, ms and plain numbers, colours as hex, a percentage or an em as text, a shadow as a list
    const native = (v: ReadValue): string | number | NativeShadow[] => {
      switch (v.type) {
        case "length": return v.unit === "px" ? v.value : v.unit === "rem" ? v.value * 16 : `${v.value}${v.unit}`;
        case "number": case "time": return v.value;
        case "color": return hex(v.text);
        case "text": return v.text;
        case "shadow": return v.layers.map(({ blur, spread, color, ...l }) => ({ ...l, blurRadius: blur, spreadDistance: spread, color: hex(color) }));
        default: throw new Error(`native: ${v.type}`);
      }
    };
    const readers = new WeakMap<object, StyleReader>();
    const styleOf = (add: number) => (doc: object, part: string, context: PartContext) => {
      if (!readers.has(doc)) readers.set(doc, readStub()({ "styles.json": JSON.stringify(doc) }, {} as ReadEnv));
      const style = Object.entries(readers.get(doc)!.style(part, context)!).flatMap(([p, v]) => (v === undefined || p === "cursor" || p === "userSelect" ? [] : [[p, native(v)] as const]));
      return Object.fromEntries(style.map(([p, v]) => [p, p === "paddingTop" && typeof v === "number" ? v + add : v]));
    };
    const runs = async (add: number, fixtures?: readonly Fixture[]): Promise<void> => {
      let body: (() => Promise<void>) | undefined;
      load(listing, "undefined", { expect, it: (_n: string, f: () => Promise<void>) => { body = f; }, nativeValue, resolveLines, resolveConformance: (o: ResolveOptions) => resolveConformance({ ...o, ...(fixtures && { fixtures }) }), myNativeAdapter: stub(), styleOf: styleOf(add) });
      await body!();
    };
    await runs(0);
    const failed = await runs(1, [factsTheme]).then(() => undefined, (e: { actual?: string[] }) => e.actual);
    expect(failed?.[0]).toMatch(/^facts row\.root .* paddingTop: the files give 5px, the model says 4px/);
  }, 60_000);
});
