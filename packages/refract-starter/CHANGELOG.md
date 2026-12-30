# @refractkit/starter

## 0.2.1

### Patch Changes

- 5d9f51b: - The starter now has utility classes: spacing (`p-md`, `mt-sm`, `gap-lg`) and background, text and border colours, with `hover:` and `focus-visible:`. A component's helper takes them as typed overrides: `button({}, { paddingInline: "lg" })`.
  - The CSS of an app has only the classes its files use. Until a file uses the theme, and in a published theme, all 893 print (6 kB gzipped). A helper module loads the code for overrides (0.5 kB gzipped) only when the build finds the words of one in the app's files, or in a published theme.
  - A name that only looks like a utility class (`acme-p-4`) is a warning, and so is a class of a family that is not on (`acme-w-full`), with the line to add.
  - `utilities: null` leaves them out; `utilities: { radii: true }` adds to them.
  - A component or a part whose class is also a utility class (`text-muted`) is the error `name.clash`: rename it, or write `utilities: { colors: { exclude: ["muted"] } }`.

## 0.2.0

The starter theme: library-neutral foundations (colours, type, spacing, radii, shadows, modes, globals) that a theme extends. First release.

Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).
