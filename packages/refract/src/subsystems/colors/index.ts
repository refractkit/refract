// colors (ADR 0008 d1): any name is a colour token (a palette or a role). Its keys beside the core token form (A0002.5).
import { name } from "../../core/grammar/index.js";
import { STEP_NUMBER } from "../../core/kinds.js";
import { bool, opt } from "../../core/schema/index.js";
import { defineSubsystem, token } from "../../core/subsystem.js";
import { COLOUR_FUNCTIONS } from "./functions.js";
import { expandLadder, HARMONY_NODE, LADDER, LADDER_ENTRY, ladderAnchorFor, ladderCurve } from "./ladder.js";

// The ladder's registry, labels, pins and explicit anchor are built (M1.T3.S7); PROVISIONAL: the `table` and `linear` curves' own maths (`LADDER_CURVES`) is M1.T3.S14's, and `harmony` is M1.T3.S13's.
const expand = (): never[] => [];

export const colors = defineSubsystem({
  key: "colors",
  functions: COLOUR_FUNCTIONS,
  generators: {
    table: { for: "ladder", curveOf: ladderCurve, modes: true, expand: expandLadder("table") },
    linear: { for: "ladder", curveOf: ladderCurve, modes: true, expand: expandLadder("linear") },
    harmony: { for: "harmony", curveOf: () => "harmony", expand },
  },
  schema: {
    "*": token("colour", {
      name: "Color",
      steps: {
        needs: "palette",
        problem: "a palette step needs the role's palette",
        fix: 'add palette: "<name>" to this token, or write a colour',
        number: STEP_NUMBER,
      },
      asChild: ["on"],
      seed: "ladder",
      seedKeep: "anchorFrom",
      seedKeepWith: ladderAnchorFor,
      extras: () => ({
        ladder: opt(LADDER),
        palette: opt(
          name({
            invalid: (v) => (v.includes(".") ? { problem: `a palette is named by its name, not a path (${JSON.stringify(v)})`, fix: `write ${JSON.stringify(v.slice(v.lastIndexOf(".") + 1))}`, code: "name.invalid" } : undefined),
          }),
        ),
        harmony: opt(HARMONY_NODE),
        // `on` (the text colour on this one, A0002.8) is a child token: the slot adds it (`asChild`). Which pairs pass contrast is the model's (M1.T3).
        live: opt(bool()),
      }),
      childExtras: () => ({ live: opt(bool()) }),
      entryExtras: () => ({ ladder: opt(LADDER_ENTRY) }),
    }),
  },
});
