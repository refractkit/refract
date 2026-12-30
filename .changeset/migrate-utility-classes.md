---
"@refractkit/migrate": patch
---

- `migrate` writes utility classes the build prints: 0.1's recipe classes become `utilities.mixins`, clashing names are settled, classes with no 0.2 form are listed with the reason, and the run says to change your markup.
- A theme with a fixed container and no `breakpoints` keeps 0.1's widths: they are written into the new theme.
- `effects.transitions` written under `base` and `variants` becomes `animation.transitions`.
