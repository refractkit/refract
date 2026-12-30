---
"@refractkit/core": patch
"@refractkit/css": patch
"@refractkit/json": patch
---

- Mode prefixes (`utilities: { colors: { modes: ["dark", "size=md"] } }`) and `group-` prefixes (`states: ["group-hover", "group-data-state=open"]`) build: each class is a rule of the model, and the families that list one no longer warn `build.not-yet`. The CSS adapter still leaves every utility out of `theme.css`.
- A mode prefix's rule has the plain `mode` condition; a printer reads the mode's `bind` from the context. A `group-` prefix's rule has a `within` whose `part` is `"group"`, the element marked `data-<prefix>-group` and never a component's part; only there a `within` has `data`. A group's condition text is its prefix (`group-hover`); a mode's stays `mode.theme=dark`, as on a part. `GROUP_PART` on `@refractkit/core/adapter` is the reserved part name.
- `selector(rule, model, core, options)` of `@refractkit/css` prints a utility rule: its class under any condition. `dark:` holds on and below the attribute and the parts whose `sets` fixes the value, and for a bound mode under its media query while the root has no attribute; `group-hover:` holds below the marked element. Every item has the specificity of the plain class.
- A mode may not be named `group` (`name.reserved`): its attribute, `data-<prefix>-group`, marks a group. This holds with no `utilities` key too, so rename such a mode.
- A brand written as a mode value (`acme`, `brand=acme`) is an error that says it is a brand and to change a token in it; it told you to declare the mode before.
- `theme.json`'s schema takes `data` in a `within`.
