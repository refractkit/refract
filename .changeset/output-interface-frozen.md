---
"@refractkit/core": patch
---

Output interface frozen. What an adapter is written against (`@refractkit/core/adapter` and `@refractkit/core/options`) is now contract level 1: its stable exports and members change only in a minor release with a migration note. A few parts stay marked `@experimental`: the part queries (until the React Native adapter), the derivation data, the browser floor, `ctx.raw`, `ctx.layers` and the queries for tools.

New for adapter authors:

- `api`: the contract level the adapter is written for (absent is 1). A level this core does not know fails the instance.
- `peers`: the packages the printed files import, with their version ranges. The manifest lists the versions every instance accepts; an instance that leaves none fails (`adapter.peer-clash`).
- `core.unknown(node)`: for the default branch of a `switch` over a model union. It throws, so the instance fails and names the member.
- A capability key this core does not know is a note (`adapter.unknown-capability`) instead of being ignored silently.
- The `FontFormat` type is exported from `./adapter`.
