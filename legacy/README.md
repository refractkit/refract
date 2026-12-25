# legacy

The 0.1 source of every package as of 0.1.66 (`866f667`), kept for reference during the 0.2 rewrite on
`next/0.2`. Nothing here is built, linted, typechecked or tested, and no folder here is a workspace package.
`main` still holds the live 0.1 line.

- `refract-0.1/` — the 0.1 core (`src`, `test`, its rollup config and `scripts/vendor.mjs`).
- `<package>-0.1/` — each other package's 0.1 source, tests and build configs. The package itself stays in
  `packages/<package>/` (or `tests/`) with its `package.json`, README, CHANGELOG and LICENSE: 0.2 publishes the
  same packages.
- `integration-tests-0.1/` — the 0.1 cross-adapter golden gate (`tests/`).
- `skills-0.1/` — the 15 consumer skills `@theme-registry/refract@0.1` shipped (`packages/refract/skills/`); 0.2 ships no skills yet (Q1403).
- `theme-fixtures-0.1/` — the 0.1 shared RawTheme fixtures (0.1 grammar); `migrate` (M1.T7) copies what it needs into its own fixtures.

## Bringing a package back (its 0.2 subtask)

1. Add its folder to `pnpm-workspace.yaml` and drop it from the left-out list there.
2. Write the new `src/`, `test/` and build configs in `packages/<package>/`; read `legacy/<package>-0.1/` for
   reference only, never import from it.
3. Add its surface to `size-budget.json` (use `entry` so shared chunks are counted).
4. `pnpm install`, then the gates: `pnpm -r build`, `pnpm typecheck`, `pnpm lint`, `pnpm size`, `pnpm test`.
5. Its line in `.changeset/config.json` (fixed group) is settled at the release (M1.T9).
