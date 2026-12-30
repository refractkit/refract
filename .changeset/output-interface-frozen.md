---
"@refractkit/core": patch
---

Output interface frozen. What an adapter is written against (`@refractkit/core/adapter` and `@refractkit/core/options`) is now contract level 1: its stable exports and members change only in a minor release (0.3.0, say) with a migration note. A few parts stay marked `@experimental` until the adapter that needs them ships: the part queries, the `contract` hook, the scoped-theme data, what follows from how CSS works, the build's message types, the option builder's own workings, the derivation data, the browser floor, `ctx.raw`, `ctx.layers` and the queries for tools. The adapter contract lists them.

New for adapter authors:

- `api`: the contract level the adapter is written for (absent is 1). A level this core does not know fails the instance.
- `peers`: the packages the printed files import, with their version ranges. The manifest lists the versions every instance accepts; an instance that leaves none fails (`adapter.peer-clash`), and a wrong package name or range fails the instance that gives it.
- `core.unknown(node)`: for the default branch of a `switch` over a model union. It throws, the message names the member, and the instance fails even when the adapter catches the error.
- A capability with a value of the wrong kind (`utilities: "yes"`) fails the instance and names the key.
- A capability key this core does not know is a note (`adapter.unknown-capability`) instead of being ignored silently.
- `contract` gets the print context as its third argument, as `exports` and `markup` do.
- `defaults` is typed by the adapter's options schema.
- The `FontFormat`, `Level`, `CodeDeclarations` and `OptionsOf` types are exported from `./adapter`.
- `LengthValue`, `NumberValue` and `StringValue` are the model's own typed values.
