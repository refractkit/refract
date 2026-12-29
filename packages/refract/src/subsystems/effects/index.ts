// effects (ADR 0008 d1): shadows, gradients, blur, opacity and stacking.
import { kw } from "../../core/catalogue.js";
import { literalOf, noString } from "../../core/grammar/index.js";
import { numberOptions, subKind } from "../../core/kinds.js";
import type { SubKindData } from "../../core/kinds.js";
import { defineSubsystem, keys, token } from "../../core/subsystem.js";
import { gradient, shadow } from "./shapes.js";

// each row says its limits once: the grammar's number case and the kind's check read it (one message source)
const OPACITY: SubKindData = { base: "number", what: "an opacity", min: 0, max: 1 };
const Z_INDEX: SubKindData = { base: "number", what: "a z-index", int: true };
const opacity = literalOf({ string: (s) => noString(s, "a number from 0 to 1", "write a number from 0 to 1 (0.5)"), number: numberOptions(OPACITY) });
const zIndex = literalOf({ string: (s) => noString(s, "a whole number", "write a whole number (10)"), number: numberOptions(Z_INDEX) });

const length = { extras: keys({ scale: "length", unit: ["px", "rem"], live: true, fluid: true }), entryExtras: keys({ scale: "length", fluid: "entry" }) };
const scaled = { extras: keys({ scale: "other", live: true }), entryExtras: keys({ scale: "other" }) };

const SHADOW = { domains: ["effects.shadow"], family: "shadows" } as const;
const BLUR = { domains: ["effects.blur"], family: "filters" } as const;

export const effects = defineSubsystem({
  key: "effects",
  catalogue: {
    // textShadow and filter read the same tokens as boxShadow (Q385); the validation pass checks the layers they cannot print (P18)
    boxShadow: { ...SHADOW, kind: "shadow", list: true, shorts: ["shadow"], keywords: kw("none") },
    textShadow: { ...SHADOW, kind: "shadow", list: true, shorts: ["text-shadow"], keywords: kw("none") },
    filter: { shorts: [{ short: "drop-shadow", wrap: "drop-shadow", ...SHADOW }, { short: "blur", wrap: "blur", ...BLUR }] },
    backdropFilter: { shorts: [{ short: "backdrop-blur", wrap: "blur", ...BLUR }] },
    opacity: { kind: "opacity", shorts: ["opacity"], domains: ["effects.opacity"], family: "opacity", bare: "percent" },
    zIndex: { kind: "integer", shorts: ["z"], domains: ["effects.zIndex"], family: "layout", keywords: kw("auto"), negative: true, bare: "number", bareRange: { int: true } },
    backgroundImage: { kind: "gradient", list: true, domains: ["effects.gradient"] },
  },
  kinds: {
    shadow,
    gradient,
    opacity: { literal: opacity, ...subKind(OPACITY), rounding: { id: "Opacity", text: "opacity steps round to 2 places", step: 0.01 } },
    integer: { literal: zIndex, ...subKind(Z_INDEX), rounding: { id: "Integer", text: "whole-number steps, such as zIndex, round to an integer", step: 1 } },
  },
  schema: {
    shadow: token("shadow", { hints: ["shadow", "shadows", "box-shadow", "box-shadows", "drop-shadow", "drop-shadows", "elevation", "elevations"], namespace: "shadow" }),
    gradient: token("gradient", { hints: ["gradient", "gradients"], namespace: "gradient" }),
    blur: token("length", { hints: ["blur", "blurs", "backdrop-blur"], ...length, min: 0, namespace: "blur" }),
    opacity: token("opacity", { hints: ["opacity", "opacities", "alpha"], ...scaled, namespace: "opacity" }),
    zIndex: token("integer", { hints: ["z-index", "z-indexes", "z-indices"], weakHints: ["z"], ...scaled, namespace: "z" }),
  },
});
