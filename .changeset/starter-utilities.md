---
"@refractkit/starter": patch
"@refractkit/core": patch
---

- The starter now has utility classes: spacing (`p-md`, `mt-sm`, `gap-lg`) and background, text and border colours, with `hover:` and `focus-visible:`. A component's helper also takes them as typed overrides: `button({}, { paddingInline: "lg" })`.
- What it costs: nothing you don't use, once your app loads `theme.css`: the build prints only the classes your files use. Until a file uses something of the theme, and in a theme you publish as a package, all 873 are printed (about 6 kB gzipped).
- With the classes on, a build that finds the theme's CSS loaded but no variable name read in your files now leaves the unread variables out of `theme.css`; `tokens: "all"` on the CSS adapter keeps them.
- A class in your markup that starts like a utility class and is none, such as `acme-p-4`, is now a warning.
- To leave them out, write `utilities: null` in your theme. To add to them, name only what you add: `utilities: { radii: true, keep: ["p-lg"] }`. An object in a child theme now merges over a parent's `utilities: true` as over the starter set written out; before, it replaced it.
- A component or a part whose class is also a utility class of the theme is now the error `name.clash`. If your project extends the starter and has one, such as a component `text-muted`, rename it, or leave the token out with `utilities: { colors: { exclude: ["muted"] } }`.
