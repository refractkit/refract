---
"@refractkit/core": patch
---

- An adapter option that the named adapter does not take now gets only that adapter's "takes no option" message, not another adapter's form text.
- A part that reads an axis with `if: { axis }` that another part carries now gets a warning (`build.axis-not-carried`) instead of a rule that never matches.
- The error for a bare `md:` prefix that is a breakpoint and a mode value now names both the width and the mode route.
- `check --list=seeds` now prints the palette step a ladder seed lands on, in text and in `--json`.
- Running a command a later release of an installed package brings now says the package is installed.
- Messages and the closing line of `refract import` now name the config file the project has, in its syntax.
- The far-seed note of a brand pair now names the pair the author wrote.
- The glossary's `apply` entry and the `merge.hidden-base` row of the messages page now say what to write.
- `build.axis-not-carried` also covers `within` and `has` reads, and its fix names the key of the axis's own form (`$part`, or `part` in the long form).
- `check --list=seeds` prints the step a re-seed's own `ladder.anchor` lands on, not the base anchor.
- `{ use: "@refractkit/dtcg" }` is read as the built-in `dtcg` when its options are checked.
- The `md:` clash error prints the real width, and the not-yet command error names the running version.
- `refract import` prints child-theme lines in JSON syntax under a JSON config.
