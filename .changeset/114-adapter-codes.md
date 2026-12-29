---
"@refractkit/core": patch
"@refractkit/conformance": patch
---

- An adapter declares the message codes it reports: `defineAdapter({ …, codes: { "plain.empty": { level: "note" } } })`, with an optional `doc`. A code is `<adapter name>.<code>`, in the adapter's own area and never a core area; `defineAdapter` throws on one that is not. An importer declares its `import.*` codes beside its kind and patterns: `"refract": { "importers": [{ "kind", "patterns", "codes" }] }`; a declaration that can't be read is a warning naming the package and the key.
- `ctx.report` takes the level from the declaration: `level` is optional for a declared code (and for a core code). A code nobody declares needs one. A message reported as an error is never lowered or switched off by the config's `messages`.
- The config's `messages` can set a declared code as it sets core's: an `"error"` can't be lowered, a misspelling gets the nearest declared code. The map is checked after the adapters load, with the codes the loaded adapters and the installed importers declare; a code in a package's area that no installed package declares (`css.*`, `dtcg.*` today) stays `config.message-package`, now naming the package. The area of a code may hold digits and hyphens (`styled-components.x`). `loadProject` loads no adapter: a code an adapter of the config may declare is a note that it was not checked.
- `@refractkit/conformance` (token and layers forms) fails an adapter that reports a code it does not declare, or a declared code with another level than the declared one.
- `import.resolver-beside` is a core code (`refract import` reports it), so the config's `messages` can set it.
