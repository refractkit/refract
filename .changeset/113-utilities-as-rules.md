---
"@refractkit/core": patch
---

- The `utilities` key builds: each class a family asks for, plain and under each prefix it lists (states, `data-`/`aria-` forms, `at`, `containers`, `env`, `print`, `rtl`/`ltr`), is a rule of the model with `owner.kind: "utility"`, the class in `owner.name` (as the manifest writes it) and `owner.selector` (escaped). `utilities` no longer warns `build.not-yet`. No first-party adapter prints the classes yet: the CSS adapter does in a later 0.2 release.
- A utility rule sits in its state's band (`hover:` with the hover rules), after the parts there, or in the env layer for `reduced-motion:`, `forced-colors:` and `more-contrast:`. Utility rules are ranked among themselves: the parts' key order, a narrower range later, then shorthand before longhand (`p-md` before `px-lg`), then by name.
- `utilities: true` adds `hover` and `focusVisible` on the colours, as the starter set says.
- Not made yet, each with a `build.not-yet` warning: mode and `group-` prefixes (once per family; its other prefixes build), `keep` and `utilities.mixins`.
- An adapter whose capabilities say `utilities: false` gets no utility rules and one note; `skip: ["utilities"]` leaves them out as well. `diagnostics.json` does not list utility rules.
