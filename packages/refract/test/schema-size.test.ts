// The size of the emitted types (Q567): the .d.ts of the raw theme is read by the editor on every keystroke (R-CORE-8).
// Fails when either count grows more than 10 % over the recorded number: raise on purpose with the step that grows the grammar (Q567).
import { describe, expect, it } from "vitest";
import { emitTs } from "../src/core/schema/index";
import { RawTheme } from "../src/subsystems/index";

// Lines of `emitTs([RawTheme])` and of `emitTs([RawTheme, RawTheme.partial()])`, counted as `text.split("\n").length`.
// 73f left 7148 and 10275; 73g named the shared forms once (reference, derivation, modifier, external, var, no-number css value).
const RECORDED = { theme: 3794, withPartial: 6767 };
const lines = (s: string) => s.split("\n").length;

describe("emitted types stay small", () => {
  const theme = lines(emitTs([RawTheme]));
  const withPartial = lines(emitTs([RawTheme, RawTheme.partial()]));
  it("RawTheme", () => expect(theme).toBeLessThanOrEqual(Math.ceil(RECORDED.theme * 1.1)));
  it("RawTheme and its partial", () => expect(withPartial).toBeLessThanOrEqual(Math.ceil(RECORDED.withPartial * 1.1)));
  it("no numbered type name", () => expect(emitTs([RawTheme, RawTheme.partial()])).not.toMatch(/export type [A-Za-z]+\d+(Token|Child|Entry|Value|PairItem|Scale|When)\b/));
});
