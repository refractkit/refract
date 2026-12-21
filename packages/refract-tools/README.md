# @refractkit/tools

Command-line tools for Refract, 0.2 (experimental until M2.1). They plug into core's `refract` bin: install the package in the
project and `refract audit` works. Without it, `refract audit` says which package to install.

```sh
npm install -D @refractkit/tools
npx refract audit
```

## `refract audit`

Lists the text/background pairings whose contrast is too low, in every part, state and mode. It loads the project the way
`refract check` does (same config, includes and in-memory build, nothing written, no adapter needed) and reads the pairings from
`checksReport(model)` of `@theme-registry/refract/query`.

```
theme diffract (WCAG 2)
8078 pairings in 12 parts: 6 problems (816 contexts), 192 disabled exempt, 578 not measurable
#ffc8c0 on #e03931  2.97:1 (needs 4.5)  text colors.danger.text[theme=dark]  background colors.danger.pressed  — button.root, 24 contexts, e.g. [theme=dark,tone=danger,kind=outline,pressed]
```

- One line per problem: the text token cell, the background token cell and the colour pair, worst first. The token cell is the colour token
  and the mode cell it was read in: the one to edit. A colour written as a literal has no token, so its raw-theme path is printed.
- The verdict uses the text's resolved size (`fontSize`, `fontWeight`). Large text (24px, or 18.66px and bold) needs 3:1 (WCAG 2) or
  |Lc| 60 (`--apca`); other text needs 4.5:1 or |Lc| 75. A size core cannot know is judged as other text and the line says "size unknown".
- Disabled contexts (`disabled` state or `aria-disabled="true"`) are exempt (WCAG 1.4.3): counted, never a problem.
- "Not measurable": a pairing core cannot know (`currentColor` text, a background image, nothing opaque under a translucent layer).
- `--verbose` lists every context under its problem, the exempt contexts and the pairings that could not be measured.
- `--theme <name>` limits the run to one theme, by the theme's name (not an adapter instance's).
- `--json` prints `{ ok, themes: [{ theme, method, checked, parts, rows, problems, exempt, skipped }] }`: every row as `checks` returns it plus
  `verdict` (`pass`, `fail`, `exempt`), `needs`, `size` and `weight`, and the grouped problems.
- Ratios are floored to two decimals (4.499 is 4.49), as core measures them; colours are judged as the build prints them.
- Exit 0 when nothing is a problem, 1 when a pairing is a problem, a theme does not build or the project has an error (an adapter's message
  never counts), 2 for a usage error or a theme name that is no theme.
- No AAA level and no Lc 90 yet.
