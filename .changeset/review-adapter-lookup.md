---
"@refractkit/core": patch
---

An adapter named in the config is looked up as Node looks a package up: in `node_modules` in the project folder and in every folder above it, up to the root. Before, a parent folder that declared no workspace was not looked in. `adapter.not-installed` now names the folders looked in.
