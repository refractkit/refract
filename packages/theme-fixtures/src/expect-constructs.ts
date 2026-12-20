// Step 178: the one-call assertion an adapter's test makes (needs vitest).
import { readFileSync } from "node:fs";
import { expect } from "vitest";
import { golden } from "./paths.ts";
import type { ConstructKind } from "./constructs.ts";
import { compareConstructs, cutConstructs, describeDiffs, firstDifferingLine } from "./constructs.ts";
import { compareOptionsOf, readCutGolden, sourceById, switchesOf } from "./constructs-files.ts";

/**
 * Asserts that a printer's file equals a golden source construct by construct (byte-equal; the part layers as a set where the source says so) and, for a source whose order is fixed, as a whole file. One call for an
 * adapter's test: `expectConstructs(printedText, "css-only/theme.css")`; for SCSS and styled-components the compiled CSS, once M2.2 defines its normal form (Q1005). `switches` overrides the source's own (an island file's).
 */
export function expectConstructs(actual: string, sourceId: string, options: { switches?: readonly string[] } = {}): void {
  const source = sourceById(sourceId);
  const owed = source.owed?.kinds ?? [];
  const keep = (c: { kind: ConstructKind }): boolean => !owed.includes(c.kind);
  const got = cutConstructs(actual, { switches: options.switches ?? switchesOf(source) }).filter(keep);
  expect(describeDiffs(compareConstructs(got, readCutGolden(source).filter(keep), compareOptionsOf(source)))).toBe("");
  if (source.unorderedParts !== true && owed.length === 0) expect(firstDifferingLine(actual, readFileSync(golden(...source.from), "utf8"))).toBe("");
}
