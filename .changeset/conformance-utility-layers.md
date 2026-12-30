---
"@refractkit/conformance": patch
---

The layers form now reads utility classes against parts: in a theme with `utilities`, a part is also probed with one class per condition made of states or a visitor's setting, which must win over the part in its own band and lower and lose to it in a later band. A printer that puts utilities in another layer fails. The default fixtures gain `utilities`; an adapter with `capabilities.utilities: false` is not probed with classes. A probe's context gains `utility`, and its `env` can name two settings (`forced-colors+reduced-motion`).
