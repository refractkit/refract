---
"@refractkit/core": patch
"@refractkit/css": patch
"@refractkit/json": patch
---

- Mode prefixes (`utilities: { colors: { modes: ["dark", "size=md"] } }`) and `group-` prefixes (`states: ["group-hover", "group-data-state=open"]`) build: each class is a rule of the model, and the families that list one no longer warn `build.not-yet`. The CSS adapter still leaves every utility out of `theme.css`.
- A mode prefix's rule has the plain `mode` condition; a printer reads the mode's `bind` from the context. A `group-` prefix's rule has a `within` whose `part` is `"group"`, the element marked `data-<prefix>-group` and never a component's part; only there a `within` has `data`. Its key is written as the prefix (`group-hover`).
- `selector(rule, model, core, options)` of `@refractkit/css` prints a utility rule: its class under any condition. `dark:` holds on and below the attribute and the parts whose `sets` fixes the value, and for a bound mode under its media query while the root has no attribute; `group-hover:` holds below the marked element. Every item has the specificity of the plain class.
- `theme.json`'s schema takes `data` in a `within`.
