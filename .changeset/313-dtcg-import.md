---
"@refractkit/dtcg-import": patch
---

- `refract import` reads `tokens.json`, the file name the DTCG adapter writes, without `--with dtcg`.
- A plain export's `$root` comes back as the group's own token (`layout.spacing`), not `layout.spacing["layout-spacing"]`, and a seed with steps beside it is one `import.root-steps` note.
- A token file that a `resolver.json` beside it names now gets an `import.resolver-beside` note: it holds the base values only, import the resolver for modes and brands.
