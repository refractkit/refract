---
"@refractkit/core": patch
---

- A bare number after a short reads as the catalogue says, in `apply`: `border-2` (and `border-t-2` to `border-y-2`) is a `2px` width, `opacity-50` is `opacity: 0.5` (0 to 100), `font-600` is `font-weight: 600` (1 to 1000), `z-10` is `z-index: 10`, and `0` is a zero length after every short that reads a length (`p-0`, `inset-0`). A token of the number's own property wins; a token of that name that another property reads (a colour `2` beside `border-2` or `outline-2`, which was the colour before) is an error naming both. A number outside the range is an error naming it, a negative is written with the minus first (`-z-10`), and a short that takes no bare number (`p-4`) lists its tokens. A token's full path on a short several properties share (`border-colors-2`) reads the property that takes its domain. The catalogue file's `bare` takes `"percent"` and `"number"` beside `"px"`, and an optional `bareRange`. No class is named with a bare number.
