// colors (ADR 0008 d1): any name is a colour token (a palette or a role). Its keys beside the core token form (A0002.5).
import { name } from "../../core/grammar/index.js";
import { STEP_NUMBER } from "../../core/kinds.js";
import { bool, opt } from "../../core/schema/index.js";
import { defineSubsystem, token } from "../../core/subsystem.js";
import { HARMONY_NODE, LADDER } from "./ladder.js";

export const colors = defineSubsystem({
  key: "colors",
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
      entryExtras: () => ({ ladder: opt(LADDER) }),
    }),
  },
});
