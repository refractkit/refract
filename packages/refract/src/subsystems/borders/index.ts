// borders (ADR 0008 d1): stroke widths, radii, offsets and styles.
import { keywordString, literalOf } from "../../core/grammar/index.js";
import { keywordProblem, printText } from "../../core/kinds.js";
import { defineSubsystem, keys, token } from "../../core/subsystem.js";

const STYLES = ["none", "hidden", "dotted", "dashed", "solid", "double", "groove", "ridge", "inset", "outset"] as const;
const strokeStyle = literalOf({ string: (s) => keywordString(s, STYLES, "a border style keyword"), anyText: true, numberFix: `write one of: ${STYLES.join(", ")}` });

const length = { extras: keys({ scale: "length", unit: ["px", "rem"], live: true, fluid: true }), entryExtras: keys({ scale: "length", fluid: "entry" }) };

export const borders = defineSubsystem({
  key: "borders",
  kinds: { strokeStyle: { literal: strokeStyle, check: (v) => keywordProblem(v, STYLES, "a border style"), print: (v) => printText(v) } },
  schema: {
    width: token("length", { ...length, min: 0 }),
    radius: token("length", { ...length, min: 0 }),
    offset: token("length", length),
    style: token("strokeStyle"),
  },
});
