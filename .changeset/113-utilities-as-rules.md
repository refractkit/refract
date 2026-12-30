---
"@refractkit/core": patch
---

- The `utilities` key builds: each class a family asks for, plain and under each prefix it lists (states, `data-`/`aria-` forms, `at`, `containers`, `env`, `print`, `rtl`/`ltr`), is a rule of the model with `owner.kind: "utility"`, the class in `owner.name` (as the manifest writes it) and `owner.selector` (escaped). `utilities` no longer warns `build.not-yet`. The JSON and CSS adapters print them.
- A utility rule sits in its state's band (`hover:` with the hover rules), after the parts there, or in the env layer for `reduced-motion:`, `forced-colors:` and `more-contrast:`. Utility rules are ranked among themselves: the parts' key order, where the classes of one condition stay together: a narrower range later, `print:` after the breakpoints and `rtl:`/`ltr:` after `print:` (`rtl:p-md` beats `lg:p-lg`), and in the env layer `reduced-motion:`, `forced-colors:`, `more-contrast:` in that order; inside one condition shorthand before longhand (`p-md` before `px-lg`), then by name.
- A spacing class names its step (`p-md`): the base spacing value has no class (no bare `p` or `gap`).
- `utilities: true` is the `spacing` family and, of the colours, the `bg-`, `text-` and `border-` classes with `hover` and `focusVisible`; list the `colors` family for the other colour shorts. `at: true` with no `breakpoints` reads the standard set, noted once.
- A keyword's value is the literal a part's `css` value gives (`w-full` is a `length` of 100 `%`).
- `isA11yEnv(condition)` on `@refractkit/core/adapter` says whether a rule sits in the env layer, for a printer of your own.
- An adapter whose capabilities say `utilities: false` gets no utility rules and one `build.not-yet` warning, "utilities are built but <adapter> doesn't print them yet"; `skip: ["utilities"]` leaves them out as well. `diagnostics.json` does not list utility rules.
