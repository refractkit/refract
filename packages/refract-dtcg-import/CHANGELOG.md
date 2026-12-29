# @refractkit/dtcg-import

## 0.2.1

### Patch Changes

- 3caa827: - `refract import` reads `tokens.json`, the file name the DTCG adapter writes, without `--with dtcg`.
  - A plain export's `$root` comes back as the group's own token (`layout.spacing`), not `layout.spacing["layout-spacing"]`, and a seed with steps beside it is one `import.root-steps` note.
  - A token file that a `resolver.json` beside it names now gets an `import.resolver-beside` note: it holds the base values only, import the resolver for modes and brands.
- cc1caa9: The types you see on hover no longer carry the project's internal plan ids (ADR, question and step numbers).
- Updated dependencies [3caa827]
- Updated dependencies [cc1caa9]
  - @refractkit/dtcg@0.2.1

## 0.2.0

The DTCG importer: `refract import` turns a DTCG file into a raw theme (experimental through 0.2.x). First release.

Coming from 0.1: [MIGRATING.md](https://github.com/refractkit/refract/blob/main/MIGRATING.md).
