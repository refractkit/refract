---
"@refractkit/core": patch
---

- An adapter declares the message codes it reports: `defineAdapter({ …, codes: { "plain.empty": { level: "note", doc: "…" } } })`. A code is `<adapter name>.<code>`, in the adapter's own area and never a core area; `defineAdapter` throws on one that is not. An importer declares its `import.*` codes beside its kind and patterns: `"refract": { "importers": [{ "kind", "patterns", "codes" }] }`.
- The config's `messages` can set a declared code as it sets core's: an `"error"` can't be lowered, a misspelling gets the nearest declared code. The map is checked after the adapters load, with the codes the loaded adapters and the installed importers declare; a code in a package's area that no installed package declares (`css.*`, `dtcg.*` today) stays `config.message-package`, now naming the package.
- An adapter or importer that declares `codes` reports only those and core's: another code is a thrown error under tests (`VITEST` or `NODE_ENV=test`) and a plain message at the level it gave in production. One that declares no `codes` is not checked yet.
- `import.resolver-beside` is a core code (`refract import` reports it), so the config's `messages` can set it.
