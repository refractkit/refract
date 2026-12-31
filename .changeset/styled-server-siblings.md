---
"@refractkit/styled-components": patch
---

The states `first`, `last`, `only`, `odd` and `even` don't count a `<style>` element: in a server component styled-components puts one before a component of your own, and the states were off by one there.
