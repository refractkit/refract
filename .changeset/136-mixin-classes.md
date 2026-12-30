---
"@refractkit/core": patch
"@refractkit/css": patch
"@refractkit/conformance": patch
---

- `utilities.mixins` builds: `mixins: ["colors.mixins.control"]` prints the mixin as the class `acme-colors-control`, with its states, widths, conditions, pseudo-elements, variables and the mixins it uses. A path of a group (`typography.mixins.text`) lists every mixin below it. The key no longer warns `build.not-yet`.
- A mixin's class comes before the property classes of the same state, so `acme-colors-control acme-bg-ink` shows the `ink` background. Of two mixin classes the later one wins, in a fixed order: `colors`, `typography`, `layout`, `borders`, `effects`, `animation`, then `components`, and inside each the order the theme writes. The order of the theme's keys changes nothing.
- A child theme's list adds to its parent's, so `utilities: { mixins: [...] }` is enough over a parent with `utilities: true`; `mixins: null` removes them all.
- `manifest.json` names them: `utilities.mixins` has the paths, in the order they win, and is absent when there are none. Skip it when you loop over the families.
- Mixin classes count and trim as the other utility classes do: an app prints those it uses, `keep` takes their names, and the build summary, `diagnostics.json`, `refract check --list=utilities` have them under `mixins`; `theme.json` has them under `rules["utilities.mixins"]`.
- A mixin whose class has the name of another class is the error `name.clash`. A mixin that reads an axis or a part of the component that uses it is an error in `utilities.mixins`: a class belongs to no component.
- The unknown-class warning finds a typo of a mixin's class, and a prefix on one (`acme-md:colors-control`), which it does not take.
- For an adapter of your own: a mixin's class has several rules in the model, one for each condition, with the same `owner.name` and `owner.path` `"utilities.mixins"`.
