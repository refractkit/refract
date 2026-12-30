---
"@refractkit/starter": patch
---

- The starter now has utility classes: spacing (`p-md`, `mt-sm`, `gap-lg`) and background, text and border colours, with `hover:` and `focus-visible:`. A component's helper also takes them as typed overrides: `button({}, { paddingInline: "lg" })`.
- What it costs: nothing you don't use, once your app loads `theme.css`: the build prints only the classes your files use. Until a file uses something of the theme, and in a theme you publish as a package, all 873 are printed (about 6 kB gzipped).
- With the classes on, a build that finds the theme's CSS loaded but no variable name read in your files now leaves the unread variables out of `theme.css`; `tokens: "all"` on the CSS adapter keeps them.
- A class in your markup that starts like a utility class and is none, such as `acme-p-4`, is now a warning.
- To leave them out, write `utilities: null` in your theme. To add to them, write an object that names the starter's own set too: it replaces `utilities: true`.
