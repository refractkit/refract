// layout (ADR 0008 d1): the length scales, the aspect ratio, and core's structure settings (A0002.13).
import { literalOf, ratioString, structures } from "../../core/grammar/index.js";
import type { IssueText } from "../../core/schema/index.js";
import { defineSubsystem, keys, setting, token } from "../../core/subsystem.js";

const ratioRange = (v: number): IssueText => ({ problem: `an aspect ratio of ${v} is not above 0`, fix: 'write a number above 0 (1.5) or "w / h" ("16 / 9")', code: "shape.out-of-range" });
const aspectRatio = literalOf({ string: ratioString, number: { gt: 0, rangeMsg: ratioRange } });

const length = { extras: keys({ scale: "length", unit: ["px", "rem"], live: true, fluid: true, at: true }), entryExtras: keys({ scale: "length" }) };

export const layout = defineSubsystem({
  key: "layout",
  kinds: { ratio: { literal: aspectRatio } },
  schema: {
    spacing: token("length", length),
    gutters: token("length", length),
    sizes: token("length", length),
    aspectRatio: token("ratio", { extras: keys({ at: true }) }),
    columns: setting((s) => structures(s).columns),
    stacks: setting((s) => structures(s).stacks),
    grids: setting((s) => structures(s).grids),
    container: setting((s) => structures(s).container),
  },
});
