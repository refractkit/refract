// colors (ADR 0008 d1): any name is a colour token (a palette or a role). Its keys beside the core token form (A0002.5).
import { name } from "../../core/grammar/index.js";
import { colourRow, rows } from "../../core/catalogue.js";
import { STEP_NUMBER } from "../../core/kinds.js";
import { bool, opt } from "../../core/schema/index.js";
import { defineSubsystem, token } from "../../core/subsystem.js";
import { COLOUR_CHECKS } from "./checks.js";
import { COLOUR_FUNCTIONS } from "./functions.js";
import { expandHarmony, harmonyClash } from "./harmony.js";
import { expandLadder, HARMONY_NODE, LADDER, LADDER_ENTRY, ladderAnchorFor, ladderCurve, SEED_KEEP } from "./ladder.js";

export const colors = defineSubsystem({
  key: "colors",
  functions: COLOUR_FUNCTIONS,
  checks: COLOUR_CHECKS,
  catalogue: rows("color:text backgroundColor:bg fill:fill stroke:stroke accentColor:accent caretColor:caret", colourRow(["colors"])),
  generators: {
    table: { for: "ladder", curveOf: ladderCurve, modes: true, expand: expandLadder("table") },
    linear: { for: "ladder", curveOf: ladderCurve, modes: true, expand: expandLadder("linear") },
    // a harmony's palettes are seeds of their own (each takes the source's ladder): they come after the source's own steps
    harmony: { for: "harmony", curveOf: () => "harmony", after: true, clash: harmonyClash, expand: expandHarmony },
  },
  schema: {
    "*": token("colour", {
      hints: ["color", "colors", "colour", "colours", "palette", "palettes"],
      name: "Color",
      namespace: "color",
      steps: {
        needs: "palette",
        problem: "a palette step needs the role's palette",
        fix: 'add palette: "<name>" to this token, or write a colour',
        number: STEP_NUMBER,
      },
      asChild: ["on"],
      seed: "ladder",
      seedKeep: SEED_KEEP,
      seedKeepWith: ladderAnchorFor,
      extras: (source) => ({
        ladder: opt(LADDER(source)),
        palette: opt(
          name({
            invalid: (v) => (v.includes(".") ? { problem: `a palette is named by its name, not a path (${JSON.stringify(v)})`, fix: `write ${JSON.stringify(v.replace(/[{}]/g, "").slice(v.replace(/[{}]/g, "").lastIndexOf(".") + 1))}`, code: "name.invalid" } : undefined),
          }),
        ),
        harmony: opt(HARMONY_NODE),
        // `on` (the text colour on this one, A0002.8) is a child token: the slot adds it (`asChild`). Which pairs pass contrast is the model's (M1.T3).
        live: opt(bool()),
      }),
      childExtras: () => ({ live: opt(bool()) }),
      entryExtras: (source) => ({ ladder: opt(LADDER_ENTRY(source)) }),
    }),
  },
});
