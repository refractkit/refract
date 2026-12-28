---
"@refractkit/core": patch
---

- A package adapter can now check its own options: `@refractkit/core/options` builds the schema (experimental, like the rest of the output interface), and the node types are exported from it and from `@refractkit/core/adapter`.
- An adapter that gives an options schema no longer gets `config.adapter-unchecked`, in the command line too, a key its schema does not have is `config.adapter-option` with the nearest option named and the config line, and `skip` is no longer reported as an unknown key.
- Core no longer applies the built-in adapters' option shapes (`files`, `shadow`, `modes`, `values`, `prefix`, `sourceMap`, …) to a package adapter's own keys, nor their not-yet notes: only `use`, `name`, `theme`, `out`, `skip`, `minify`, `banner` and `tokens` are core's.
- An adapter whose `options` is not an object schema made with `@refractkit/core/options` now fails its instance with a message that names the adapter as the fault.
