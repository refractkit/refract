# CI
<!-- template: guide -->

Run Refract in a pipeline: which command to run, in what order, what each exit code means and how to read the result as data.

<a id="rule-ci-commands"></a>
Four commands matter in CI. Each exits 0 when it passes and 1 when it finds a problem:

| Command | Fails when | Use it to |
| --- | --- | --- |
| `refract build` | the theme, the config or an adapter instance has an error | build the output before your app builds (`prebuild`) |
| `refract check --strict` | anything `build` fails on, or a key or an adapter that is not built yet is in use | fail on every fault, write nothing |
| `refract build --check` | the committed `refract/` differs from what a build writes | keep committed output fresh |
| `refract audit` | a text and background pairing has too little contrast | gate colour changes (needs `@refractkit/tools`) |

`check` builds in memory and writes nothing. It also finds what a build never does: an output folder that does not exist (`project.folder-missing`, a warning: run `refract build` first), a `.dockerignore` that hides it, a peer package that resolves to two copies, an unlayered `.scss` rule and a variable in your CSS that no build prints ([the findings](../reference/cli.md#rule-check)).

<a id="rule-ci-recipe"></a>
A pipeline for an app that does not commit its output builds first, then checks, then audits:

```yaml
name: theme
on: [push, pull_request]
jobs:
  theme:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npm ci
      - run: npx refract build
      - run: npx refract check --strict
      - run: npx refract audit
```

`npm ci` runs the `prepare` script `init` wrote, which is `refract build --soft`, so it never fails the install. The `build` step is the strict one. Node 22.18 or later is the floor; `22` takes the latest 22. For an app that commits `./refract/`, replace the `build` step with `npx refract build --check` ([committed output](monorepo-deploy-docker.md#rule-ci-check-folder)).

<a id="rule-ci-exit-codes"></a>
**Exit codes.** 0 is a pass. 1 is a theme, build or adapter error, and also a config key that is unknown or of the wrong shape, a theme file the config names that is missing, `--only` with a name that is neither a theme nor an instance (`config.unknown-only`), a stale folder under `build --check` and a failed `budget: { strict: true }`. 2 is usage: an unknown command or flag, no theme file, two theme files or two config files (`config.two-files`), or a config that does not parse. 70 is an internal error. 130 and 143 are a stop by SIGINT and SIGTERM ([the table](../reference/cli.md#exit-codes)). `build --soft` turns a missing theme, an error and a failed strict budget into warnings and exit 0: use it for an install hook, never for the gate.

<a id="rule-ci-warnings"></a>
A warning does not fail a run. To fail on one kind, raise its level in the config (`messages: { "build.budget": "error" }`; [Messages](../reference/messages.md) lists the codes), or turn on `budget.strict` to fail on a size over its limit ([Config](../reference/config.md#rule-config-budget)). `--strict` raises only the warnings about keys and adapters not built yet.

<a id="rule-ci-json"></a>
**Read the result as JSON.** `--json` prints one envelope on stdout and nothing else, so a script can read it whatever the exit code:

```sh
npx refract check --strict --json | node -e 'const r = JSON.parse(require("fs").readFileSync(0)); console.log(r.ok, r.counts)'
```

`ok` is true when the exit code is 0, `counts` is `{ error, warning, note }`, `messages` and `findings` hold what was found, and `result` holds the command's own answer: for `build --check`, `result.stale` lists each folder with the files `changed`, `missing` and `extra`; for `audit`, one row per pairing; for `check --fix`, `fixed` and `left`. Every command's `result` is in [the table](../reference/cli.md#rule-json-results).

## Next steps

- [CLI](../reference/cli.md): Every command, flag and exit code.
- [Monorepo, deploy and Docker](monorepo-deploy-docker.md): Committed output and a container build in CI.
- [Messages](../reference/messages.md): Find the code a failing run printed, and whether it can be lowered.
