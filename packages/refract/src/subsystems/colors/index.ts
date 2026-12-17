// colors (ADR 0008 d1): any name is a colour token (a palette or a role). Its keys beside the core token form (A0002.5).
import { name } from "../../core/grammar/index.js";
import { valueForms } from "../../core/grammar/index.js";
import { bool, opt, unknown } from "../../core/schema/index.js";
import { defineSubsystem, token } from "../../core/subsystem.js";
import { HARMONY_NODE, LADDER } from "./ladder.js";

export const colors = defineSubsystem({
  key: "colors",
  schema: {
    "*": token("colour", {
      name: "Color",
      extras: (source) => ({
        ladder: opt(LADDER),
        palette: opt(name()),
        harmony: opt(HARMONY_NODE),
        // The text colour on this one: any token value (A0002.8). Which pairs pass contrast is M1.T1.S14's.
        on: opt(valueForms(source, "token").value),
        live: opt(bool()),
        at: opt(unknown()), // M1.T1.S14 types the at map
      }),
      childExtras: () => ({ live: opt(bool()) }),
      entryExtras: () => ({ ladder: opt(LADDER) }),
    }),
  },
});
