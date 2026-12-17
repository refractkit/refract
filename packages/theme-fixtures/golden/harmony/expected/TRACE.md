# M1.T0.S9 trace: expected output of the harmony golden (CSS adapter)

The theme is `../theme/harmony.ts` (and the clash case `../theme/clash.ts`), built with `../refract.config.ts`
(prefix `hm`, one theme, the CSS adapter with its defaults, strategy `composed`). Records are `notes/adr-0.2/` and
the conventions spec `docs/steps/40-m1-t0-s3-conventions.md` (C-numbers) in the notes repo, as read on 2026-12-16;
0.1's members and rotations are `HARMONY_SCHEMES` in `library/packages/refract/src/subsystems/colors/normalize.ts`
on `main` (0.1.x). Line numbers are `theme.css` lines. Run 1 (step 61a, in session) covers `theme.css` and
`clash-messages.json` (widened after the review, Q507) and `messages.json` (Q505); run 2 (step 61b) adds `manifest.json` and the JSON form of both themes.

Colour values come from `scratch/worked-example-0.2/check/harmony-colours.mjs` in the notes repo (table in
`check/harmony-colours.md` beside it): values only, the CSS is written by hand, as M0.T9's `resolve-colours.mjs`.
It uses 0.1's gamut map (lightness and hue held, chroma bisected into sRGB) and A0002.9's `table` curve.

## Members and rotations (0.1's, A0002.9)

| Source | Scheme | Members (rotation) | Tokens |
|---|---|---|---|
| `brand` 255° | `complement` | complement (180°) | `colors.brand-complement` 75° |
| `accent` 150° | `analogous` | analogous1 (−30°), analogous2 (+30°) | `colors.accent-analogous1` 120°, `-analogous2` 180° |
| `info` 220° | `split-complement` | split1 (150°), split2 (210°) | `colors.info-split1` 10°, `-split2` 70° |
| `tri` 300° | `{ triadic: ["mint", "coral"] }` | triadic1 (120°) → mint, triadic2 (240°) → coral | `colors.tri-mint` 60°, `colors.tri-coral` 180° |
| `quad` 20° | `tetradic` | tetradic1 (90°), complement (180°), tetradic2 (270°) | `colors.quad-tetradic1` 110°, `-complement` 200°, `-tetradic2` 290° |

## Trace: `theme.css`

| Block (lines) | Record |
|---|---|
| layer statement (1-7) | C38 (Q498): the 25 names, no `dN` |
| `:root` (10-48) | A0003.4 "Root"; A0010.6 `--<prefix>-<path>`; colours print as `oklch()` at 4 decimals (A0008.3 "Colours print as `oklch()` in every CSS-family print", Q254) |
| `--hm-colors-brand` and `-50 … -950` (11-22) | A0002.9 `ladder: { at }` "alone is the default curve and labels plus those pins": the `table` curve, labels 50–950 (Q291); anchor k = 500 (T 64 nearest L 62, Q317); the seed exact at 500; pins replace their step |
| `--hm-colors-brand-100` (13) | the `{ l: 95, c: 0.4 }` pin: `l` absolute, `c` × the seed's chroma, mapped (A0002.9 "`at` hand-places labels") |
| `--hm-colors-brand-900` (21) | the plain-colour pin `#1e1b4b`: printed as its own value (hue 281.2883), it does not follow the seed |
| `--hm-colors-brand-complement` (23) | A0002.9 "Each member is promoted to a palette of its own … `colors.<source>-<member>` (Q266), whose base is the source's base with the hue turned (lightness and chroma held, then mapped)"; A0008.3 "`adjust: { h }` by the member's rotation". 0.62 0.16 75 is outside sRGB; mapped to chroma 0.1308 (pick P2) |
| `--hm-colors-brand-complement-50 … -950` (24-34) | A0002.9 "which takes the source's `ladder` setting, so it gets its own ladder": the table curve over its own seed, anchor 500 (pick P3) |
| `--hm-colors-brand-complement-100` (25) | A0002.9 "Of the source's pins, the `{ l, c, h }` ones carry (they follow the member's own seed)": `l` 95, `c` 0.4 × 0.1308, hue 75 (pick P5) |
| `--hm-colors-brand-complement-900` (33) | "a plain-colour pin stays on the source (Q353)": the curve's value, not `#1e1b4b` (pick P4) |
| accent, info members (35-40) | one colour each: no `ladder` on the source, so none on the member (A0002.9 "Nothing is generated unless asked") |
| `--hm-colors-tri-mint`, `-coral` (41-43) | A0002.9 "The object form renames the members in order"; coral mapped to chroma 0.1089 |
| quad members (44-47) | tetradic's middle member is named `complement` (0.1), so `colors.quad-complement`; mapped to chroma 0.0935 |
| member tokens right after their source | pick P1 |
| no variable for `harmony` | pick P7 |

## Trace: `clash-messages.json`

| Field | Record |
|---|---|
| the build fails with four errors, collect-all | A0002.9 "A promoted name that clashes with an authored palette is an error naming the object form"; A0008.3 "A member clashing with another palette is an error from the hook's shape check"; Q507 (review M3): the check runs on printed variable names (C26's uniqueness check), so a source's child (`colors.info.complement`) and ladder steps (`colors.tri.500`, `.600`, from members renamed to labels) clash too; A0001.8 reports all failures together |
| `code: "name.clash"`, `level: "error"` | C5 area `name` ("names: clash, …"); C49 uses the same code for another clash; pick P6 |
| `path`: the other token; `sources`: the source's `harmony` setting | C3 "`sources` lists the other side of a two-sided message only; the message's own entry is `path`"; pick P6 |
| `fix` names the object form | A0002.9 "an error naming the object form" |
| order: theme order of the clashing tokens | pick P6 |

## Trace: `messages.json` (the harmony theme's build)

| Field | Record |
|---|---|
| one `note` per member the map lowers: `brand-complement`, `tri-coral`, `quad-complement` | Q505 (review M4): a member that the gamut map lowers is a note naming it, the chroma asked and printed, and its source's `harmony` setting; code `value.mapped-srgb` (C5's `value` row: "colours mapped into sRGB"; conventions §1 names it). One per member seed, not per ladder step (a step's chroma is the curve's, not the member's) |
| `path` the member token, `sources` the source's `harmony` | C3 |
| chroma at 4 decimals as printed; the asked chroma as the source's mapped value | `theme.css`; P2 |

## Picks (for skim or veto)

- **P1.** A member's tokens print right after its source's tokens (seed, then its ladder steps), members in the
  scheme's order; the manifest's `tokens` lists them in the same order.
- **P2.** A member's seed is the source's mapped seed with `h + rotation` (mod 360), lightness and chroma held, then
  mapped once (M0.T9's rule: seeds are mapped first, a derivation runs on the mapped seed, each result is mapped
  once). Three of the twelve members lose chroma to the map (`brand-complement` −0.0292, `tri-coral` −0.0111,
  `quad-complement` −0.0065); each is a note in `messages.json` (Q505, which settles finding F2).
- **P3.** A member's ladder anchor is found on its own seed (Q317's nearest-label rule runs "on the seed where the
  palette is defined", here the generated seed); lightness is held, so it is always the source's label.
- **P4.** The plain-colour pin `900: "#1e1b4b"` is not carried: `brand-complement-900` is the curve's value.
- **P5.** A carried `{ l, c }` pin's `c` multiplies the member's mapped chroma (the pin "follows the member's own
  seed").
- **P6.** A clash is `name.clash`, `path` the other token (the authored palette, the source's child or the ladder
  step), `sources` the source's `harmony` setting; one message per printed variable, in theme order; `problem` names
  both paths and the variable, `fix` the object form, as written in `clash-messages.json`.
- **P7.** `harmony` is a setting, not a token: no variable, no manifest entry (0.1 stripped it the same way).

## Findings (for the records pass)

- **F1.** Decided Q507: A0002.9's clash rule and C26's uniqueness check cover every printed variable name (a child of
  the source, a ladder step, an authored palette). Records edit: A0002.9, A0008.3, C26.
- **F2.** Decided Q505: a member lowered by the map is a `value.mapped-srgb` note. Records edit: A0002.9 ("lightness
  and chroma held, then mapped; a lowered member is a note"), the conventions code table.
- **F3.** A0005.2's "No `generated` map: the build generates no token (Q333)" reads against harmony members (and
  ladder steps), which are generated tokens of the model (A0008.3). Q333 is about fold names; reword it so it does
  not read as "no generated tokens".

## Trace: `manifest.json` (run 2)

Same top-level keys, order and `manifest`/`theme`/`outputs` shape as the extras manifest (ADR 0005 decision 2). `fonts`
`[]`; `modes`, `components`, `elements`, `scopes`, `presets`, `utilities` `{}`. There is no manifest for the clash
case: its build fails (`clash-messages.json`).

| Key group | Record |
|---|---|
| `theme`: `name` `harmony`, `prefix` `hm`, `strategy` `composed`, `root` `:root`, `layers` (25) | A0005.2 `theme`; `refract.config.ts`; C38 |
| `tokens`: every `--hm-*` variable of `:root` (11-47), in `:root` order, kind `color` | A0005.2 `tokens`; A0008.3 kinds. The seed `colors.brand`, its steps `colors.brand.50 … .950` (path `.` before the label, as extras' `colors.brand.soft`) |
| member tokens `colors.<source>-<member>` and, for `brand`, its own ladder `colors.brand-complement.50 … .950` | A0002.9 "Each member is promoted to a palette of its own … `colors.<source>-<member>` (Q266)": a member is a token like a ladder step (P8); P1 (right after its source) |
| `structures: {}` | A0005.2 key `structures`; harmony has no structure setting (A0008.3 hook 7 is layout's) |
| no entry for `harmony` | P7 |
| `outputs.css` | as the extras manifest |

### Picks (run 2, for skim or veto)

- **P8.** A harmony member is listed in `tokens` like any token: path `colors.<source>-<member>` (a name with a dash,
  one segment), variable `--hm-colors-<source>-<member>`, kind `color`. Q511 (review m6): a member's entry (not its
  ladder steps) also carries `"$extensions": { "com.refractkit.profile": { "source": "colors.<source>.harmony" } }`,
  the key components and structures use, so a consumer can tell a member from an authored palette. Records edit:
  A0005.2 `tokens`.

- **Step 67a** (Q531, Q536, Q532): the manifest gains `breakpoints: {}`, `containers: {}` and `outputs.css.subpaths: ["./theme.css"]`.
