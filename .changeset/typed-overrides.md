---
"@refractkit/core": patch
---

A part helper takes utility classes as its second argument, written as CSS properties: `button({ kind: "soft" }, { padding: "lg", color: { base: "ink", hover: "brand-600" } })` adds `df-p-lg`, `df-text-ink` and `df-hover:text-brand-600` after the part's class. The properties, values and conditions are typed from the families the theme lists in `utilities`, so an unlisted one is a type error, and the helper warns in development. The build writes one `utilities/<family>` module per family, shared by all components, and `utilities` in `manifest.json` holds the same data for `createHelpers`. A theme without `utilities` gets no code for them; `createHelpers` then warns in development about a manifest that lists some.

A value and a condition are written as they stand in the class (`"brand-600"`, `"focus-visible"`). `apply` removes the override classes an earlier `apply` of the same part added to the element. A token named like a keyword of its property, with another value (`borders.style.dashed: "solid"`), is now the error `name.clash` when its family is listed: one override would mean two classes.
