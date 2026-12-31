---
"@refractkit/core": patch
---

An adapter that prints no CSS gets the value of a transition or an animation whose timing function is a `cubic-bezier()`, written or read from an easing token. It was handed no value. A timing function in a layer is an `easing` now, a keyword too (it was a `string`), as an easing token's value is.
