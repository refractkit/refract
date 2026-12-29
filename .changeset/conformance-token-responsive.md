---
"@refractkit/conformance": patch
---

The token form checks responsive values: each `when` entry of a token (`at`, `when`; breakpoints only) is read at its width under the modes it names and compared with the model's value (`core.values()`). A reader gets the width as a new optional field, `ReadEnv.when` (`{ kind: "at", min?, max?, unit: "px" }`, `max` exclusive, as core's `ConditionDescriptor`); a reader that ignores it fails on every token with a width, the line naming the token, the width and the modes. `readCssVariables` answers it from the printed `@media` / `@container` blocks, `readJson` from the `responsive` entries. A new fixture, `responsive`, joins the default set, and a new export, `expected(fixture)` (typed `Expected` / `ExpectedToken`), gives what each fixture is checked against: every token's value at the defaults, per mode combination and per width.
