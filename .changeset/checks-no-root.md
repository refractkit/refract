---
"@refractkit/core": patch
---

`refract audit` no longer stops with an internal error on a component that styles a part and not its root. The part is measured on its own background, or left out when nothing opaque is known under it.
