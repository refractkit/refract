---
"@refractkit/core": patch
---

- An app build warns about a name in your files that starts as a utility class of the theme does and is none (`value.utility-class-unknown`): a typo, prefixes in the wrong order, a prefix the family does not list, a token `include` or `exclude` leaves out, a step or number no token has, or a name built from parts. Only what stands where a class does is read: a `class` or `className`, a call such as `cn()` or `classList.add()`, and `@apply`. Each file gets one warning; `--json` has every name with its line and fix. Without a theme prefix only a typo of a token's name is reported.
- A class of a family the theme does not list (`acme-w-full` without `sizing`) is one warning for the family, with the line to add to the theme's file: `utilities: { sizing: true }`. A single word (`acme-flex`) may be the app's own class and is not reported.
- `refract check --list=utilities` sums up the utility classes by family and property; `refract check --list=utilities p-` lists those that start so, each with its declaration and whether your files use it. It also says which families the component helpers carry override code for, and one place that caused each.
