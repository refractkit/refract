---
"@refractkit/core": patch
---

- A bare number after a short reads as the catalogue says, in `apply` and the class strings of overrides: `border-2` is `border-width: 2px`, `opacity-50` is `opacity: 0.5` (0 to 100), `font-600` is `font-weight: 600` (1 to 1000), `z-10` is `z-index: 10`; a token of that name wins, a number outside the range is an error naming the range, and a short without a flag (`text-2`) names the token form. The catalogue file's `bare` takes `"percent"` and `"number"` beside `"px"`, and an optional `bareRange`. No class is named with a bare number.
