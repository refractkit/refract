// layout (ADR 0008 d1): the length scales, the aspect ratio, and core's structure settings (A0002.13).
import { literalOf, ratioString, structures } from "../../core/grammar/index.js";
import { numberOptions, subKind } from "../../core/kinds.js";
import type { SubKindData } from "../../core/kinds.js";
import { defineSubsystem, keys, setting, token } from "../../core/subsystem.js";

// the row says it once: the grammar's number case and the kind's check read it
const RATIO: SubKindData = { base: "number", what: "an aspect ratio", above: 0, pattern: /^\s*[0-9.]+\s*\/\s*[0-9.]+\s*$/ };
const aspectRatio = literalOf({ string: ratioString, anyText: true, number: numberOptions(RATIO) });

const length = { extras: keys({ scale: "length", unit: ["px", "rem"], live: true, fluid: true }), entryExtras: keys({ scale: "length", fluid: "entry" }) };

export const layout = defineSubsystem({
  key: "layout",
  kinds: { ratio: { literal: aspectRatio, ...subKind(RATIO) } },
  schema: {
    spacing: token("length", length),
    gutters: token("length", length),
    sizes: token("length", { ...length, min: 0 }),
    aspectRatio: token("ratio"),
    columns: setting((s) => structures(s).columns),
    stacks: setting((s) => structures(s).stacks),
    grids: setting((s) => structures(s).grids),
    container: setting((s) => structures(s).container),
  },
});
