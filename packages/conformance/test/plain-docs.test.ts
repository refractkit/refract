// Step 106b: the `plain` adapter of "Write an adapter" (its last listing) with the reader of "Test it" passes the default fixtures, as the two pages claim. Both are read from the pages, so the pages cannot drift.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import ts from "typescript";
import { defineAdapter, isColor, isLength, isNumber, isString } from "@refractkit/core/adapter";
import { lines, runTokenConformance } from "../src/index.ts";
import type { AdapterUnderTest, Read } from "../src/index.ts";
import { scalar } from "../src/readers.ts";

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
    expect(r.counts["when"]).toBe(17); // 11, and follow's md and echo's sm and md (step 110, and mg's md and mf's two combinations at md, 110b)
  }, 60_000);
  it("the same adapter without the t.when line fails the responsive fixture (the diff of the walkthrough is needed)", async () => {
    const plain = load(adapterSource.replace(/^.*\.\.\.t\.when\.map.*$/m, ""), "plain", { defineAdapter, isColor, isLength, isNumber, isString }) as AdapterUnderTest;
    const r = await runTokenConformance({ adapter: plain, read: load(readerSource, "read", { scalar }) as Read });
    expect(r.failures.filter((f) => f.check === "when").length).toBe(17);
  }, 60_000);
});
