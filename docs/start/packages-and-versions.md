# Packages and versions

Refract is a set of packages that version on their own. This page says what each is, how settled it is, and what to pin.

Coming from 0.1? The scope changed from `@theme-registry/refract` to `@refractkit/*`: [Migrate from 0.1](../guides/migrate-from-0.1.md) lists what moved and converts a theme in one command.

<a id="rule-packages-table"></a>
You install `@refractkit/core` (it has the `refract` command) and the adapter you print with; `refract init` installs both. The rest you add when you use them.

| Package | What it is | Level |
| --- | --- | --- |
| `@refractkit/core` | the core and the `refract` command | stable, its output interface (`@refractkit/core/adapter`) included: [frozen](../adapters/custom/contract.md#rule-contract-freeze) from 0.2.4 |
| `@refractkit/css` | the CSS adapter: `theme.css`, the typed helpers | stable |
| `@refractkit/scss` | the SCSS adapter: a Sass module with variables and mixins ([SCSS](../adapters/scss/start.md)) | stable |
| `@refractkit/styled-components` | the styled-components adapter: components, `GlobalStyle`, tokens and helpers ([styled-components](../adapters/styled-components/start.md)) | stable |
| `@refractkit/json` | the JSON adapter ([JSON](../adapters/json.md)) | stable |
| `@refractkit/conformance` | the test suite for an adapter of your own ([Test it](../adapters/custom/test-it.md)) | experimental |
| `@refractkit/dtcg` | the DTCG adapter ([Export](../adapters/dtcg/export.md)) | experimental |
| `@refractkit/dtcg-import` | the DTCG importer, for `refract import` ([Import](../adapters/dtcg/import.md)) | experimental |
| `@refractkit/migrate` | `refract migrate`, 0.1 to 0.2 ([the command](../reference/migrate.md)) | experimental |
| `@refractkit/tools` | `refract audit` and `refract explain` ([CLI](../reference/cli.md#rule-audit)) | experimental |
| `@refractkit/starter` | a starter theme to extend ([With the starter](first-hour.md#5-with-the-starter)) | experimental: its values can change |
| `@refractkit/manifest` | a stub: a shared library lists it as a peer, and the build links the real folder over it ([Monorepo](../guides/monorepo-deploy-docker.md#rule-mono-link)) | internal: not for direct use |

<a id="rule-stability"></a>
**What the levels mean.** Every package is on `0.x`, and a minor release may carry a breaking change. `init` writes `^0.2.0`, which takes patch releases; for an experimental package (or anywhere you want no surprise) remove the caret: `npm install -D -E @refractkit/dtcg` pins the exact version, and a caret range within `0.2` is the honest middle for the stable ones. *Stable* means the page on this site is what the package does and a change is written in the [changelog](https://github.com/refractkit/refract/blob/main/CHANGELOG.md). *Experimental* means it can change in a `0.2.x` release, with a changelog note, so read the note before you update. Core's output interface is the contract an adapter is written against: [frozen](../adapters/custom/contract.md#rule-contract-freeze) from 0.2.4, and an adapter states a peer range on core.

<a id="rule-patches"></a>
**What a patch may do.** A patch never stops a theme that built before. A new check starts as a warning and becomes an error in the next minor at the earliest, named in the changelog. Output that was already wrong in every browser is the exception, and it is a warning too. *Stable* means: patches are safe, and a minor may change things and says how to move.

<a id="rule-versions-together"></a>
**Which versions go together.** Each package has its own number, so there is no lock-step. Install packages of the same `0.2` line (a package states a peer range on core). `refract --version` prints core's version, and the `refract` field of every `--json` envelope has it ([CLI](../reference/cli.md#rule-cli-first-minute)). A theme package that other apps import gets a version of its own, set in the generated `package.json` ([Ship the output as a package](../adapters/ship-a-package.md)).

<a id="rule-what-is-not-here"></a>
**Not in 0.2, and where it is.** The MCP server, the Figma bridge and the skills are only in 0.1 for now (`@theme-registry/refract-mcp`, `-figma`). The 0.1 packages stay installable and get no new release; they are deprecated after 0.2.0. [What 0.2 does not build yet](../reference/cli.md#rule-cli-not-yet) lists the commands and keys that a build skips with a warning, and [Migrate from 0.1](../guides/migrate-from-0.1.md) covers the move.

<a id="rule-js-floor"></a>
**What the packages need.** Node 22.18 or later to run `refract`; Chrome 111, Safari 15.4 or Firefox 113 for the printed CSS; ES2020 for the JavaScript the packages ship ([Getting started](getting-started.md#rule-what-it-needs)).

## Next steps

- [Getting started](getting-started.md): Install the first two packages with `init`.
- [CLI](../reference/cli.md): The commands each package adds.
- [Migrate from 0.1](../guides/migrate-from-0.1.md): The scope changed from `@theme-registry/refract*` to `@refractkit/*`.
