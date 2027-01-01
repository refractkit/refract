---
"@refractkit/core": patch
"@refractkit/css": patch
"@refractkit/scss": patch
"@refractkit/styled-components": patch
"@refractkit/migrate": patch
---

A child theme with a `route` (an island or a `"mode"` child) can now change a component's declarations, a mixin's and a global element's, not only token values. An island's file also repeats the other rules of a property it changes, so an axis value, a breakpoint or a state still wins inside it. An entry for a condition the part doesn't have and a declaration an island removes are errors (`merge.scoped-structure`); a `"mode"` child may remove one, unless the parent's other rules give the property different values there. `utilities`, `presets`, accessibility entries and a mixin's utility class stay the parent's, with the new warning `merge.scoped-shared`.

New warning `cascade.mode-hides`: a part that sets a property under some values of a mode only, where another rule of the part (a breakpoint, another axis, a shorthand) sets it for the others. Under the other values of the mode, the breakpoint's, the axis's or the shorthand's value does not show; set the property there without a mode too.

`refract migrate` no longer says that a scope's rule changes print nowhere.

Fixes:

- `chip: { instance: "button", … }`, the short form of a component whose only part is another component, is an instance as the long form is: its rules win over the button's axis values.
- In Safari, a property set under some values of a mode only, with nothing below it, lost its value under the others. It now falls back as it does in Chrome.
- A value a part's mixin sets for a state or a width is no longer replaced, under the other values of the mode, by the part's base value.
