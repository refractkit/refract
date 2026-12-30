---
"@refractkit/core": patch
---

- An app build (`refract build`, `dev`, the Vite and Next plugins) prints only the utility classes the project's files use: a class written out (`acme-p-lg`), or one a part's override names by its property, value and condition (`{ padding: { md: "lg" } }`). The tokens only a dropped class reads are left out too. An app uses the theme when a file writes a class or a variable of it, or imports its output (`@refract-theme/…`, or a path into the output folder); until then every class prints and the summary says so. So an app with such a class or import and no variable now gets its unused tokens left out, where it printed them all before. The summary says `utility classes: 16 of 873 printed`. The manifest, the types and the JSON still list every class.
- To print every class, set `tokens: "all"` on the CSS adapter, or `content: []`. A theme with `package` or `link`, and `build()` with no scan, print every class as before. A class name built from parts (`"acme-p-" + size`) is not found: write it out, or name it in `utilities.keep`.
- `utilities.keep` works: its classes print whatever the scan finds, and it only ever adds. A child theme's `keep` joins its parent's; `keep: null` removes the parent's. A name that is no class of the theme is the warning `value.utility-keep-unknown`.
- Classes with several prefixes (`acme-md:hover:bg-ink`) print where a file or `keep` has them, in one order.
- `build()` takes `scan.text`, what the scanned files hold beside the variable names, and `summary.classes` says how many classes each CSS instance printed.
