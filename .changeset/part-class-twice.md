---
"@refractkit/core": patch
---

- New warning `name.class-twice`: a part prints the class of another component's part, of a component (`card` with the part `title`, and `card-title`) or of a structure (`stack` with the part `sm`, and `layout.stacks.sm`). Both styles land on one element. Rename one of the two.
