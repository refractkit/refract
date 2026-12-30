---
"@refractkit/starter": patch
"@refractkit/core": patch
---

- The starter now has utility classes: spacing (`p-md`, `mt-sm`, `gap-lg`) and background, text and border colours, with `hover:` and `focus-visible:`. A component's helper takes them as typed overrides: `button({}, { paddingInline: "lg" })`.
- The CSS of an app has only the classes its files use. Until a file uses the theme, and in a published theme, all 893 print (6 kB gzipped). A helper module now imports its families' small tables (0.9 kB gzipped).
- A name that only looks like a utility class (`acme-p-4`) is a warning.
- `utilities: null` leaves them out; `utilities: { radii: true }` adds to them.
- A component or a part whose class is also a utility class (`text-muted`) is the error `name.clash`: rename it, or write `utilities: { colors: { exclude: ["muted"] } }`.
