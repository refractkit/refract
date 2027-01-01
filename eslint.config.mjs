// Lint for the workspace packages' sources and tests. Typecheck (`pnpm typecheck`) stays the type gate; this
// catches what types don't: unused code, unsafe patterns, mistakes typescript-eslint knows about, and (below)
// the import-direction rule (goal 4, conventions C34/C35).
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";
import { builtinModules } from "node:module";

// Boundaries (conventions C34/C35). Relative-path direction inside `packages/refract/src` is NOT linted here: it is
// checked on resolved paths by `packages/refract/test/import-direction.test.ts` (a `../` count can't be exact).
// What lint does cover is what string matching gets exactly right: Node built-ins and globals outside `cli/`, and
// package names in the other workspace packages.
const NODE_MSG = "Node built-ins are for cli/ only: core and subsystems run in a Worker, so take the value as an argument.";
const builtins = [...new Set(builtinModules.filter((n) => !n.startsWith("_")).flatMap((n) => [n.replace(/^node:/, ""), `node:${n.replace(/^node:/, "")}`]))];
const topLevel = [...new Set(builtins.filter((n) => !n.startsWith("node:")).map((n) => n.split("/")[0]))];
const nodeBan = {
  files: ["packages/refract/src/**/*.ts"],
  ignores: ["packages/refract/src/cli/**"],
  rules: {
    "no-restricted-imports": ["error", { paths: builtins.map((name) => ({ name, message: NODE_MSG })), patterns: [{ group: ["node:*", ...topLevel.map((n) => `${n}/*`)], message: NODE_MSG }] }],
    "no-restricted-globals": ["error", ...["process", "Buffer", "require", "__dirname", "__filename", "global"].map((name) => ({ name, message: NODE_MSG }))],
    // `import("node:fs")`: no-restricted-imports does not see dynamic imports.
    "no-restricted-syntax": ["error", { selector: `ImportExpression > :matches(Literal[value=/^node:/], ${builtins.filter((n) => !n.startsWith("node:")).map((n) => `Literal[value="${n}"]`).join(", ")})`, message: NODE_MSG }],
  },
};

// `css-print` (private) is held to the adapters' rule; the CSS-family adapters may also import it, and the JSON adapter for the one file its build bundles.
const CSS_FAMILY = ["refract-css", "refract-scss", "refract-styled-components"];
const ADAPTERS = ["css-print", "refract-css", "refract-scss", "refract-styled-components", "refract-json", "refract-dtcg"];
const TOOLS = ["refract-tools", "refract-migrate", "refract-starter", "refract-dtcg-import", "refract-mcp", "refract-figma", "create-refract-theme"];
const pkgGlob = (names, dir) => names.map((n) => `packages/${n}/${dir}/**/*.ts`);
const ADAPTER_MSG = "An adapter imports `@refractkit/core/adapter` (the output interface and naming helpers) and `@refractkit/core/options` (its options schema) only: no root, no deep path, no other package.";
const TOOL_MSG = "A tool package imports core's public entries and adapter packages' roots: no deep path.";
// Regexes, not globs: gitignore-style groups can't both exclude a package and re-include its `/adapter`.
const rx = (regex, message) => ({ regex, message });
const adapterPatterns = (root, friends = []) => [
  // The other package of each family, and any deep path; `/adapter` and `/options` (and, for tests, the core root and `/build`, which runs the theme to print) is the way in.
  rx(root ? `^@refractkit/(?!(core(/adapter|/build)?${friends.map((f) => `|${f}`).join("")})$)` : `^@refractkit/(?!(core/(adapter|options)${friends.map((f) => `|${f}`).join("")})$)`, ADAPTER_MSG),
];
const packageBlocks = [
  { files: pkgGlob(ADAPTERS, "src"), rules: { "no-restricted-imports": ["error", { patterns: adapterPatterns(false) }] } },
  // The JSON adapter follows the value shapes the DTCG adapter owns (step 204, Q1116): it imports that one package's root (both scopes), and the private `css-print` for the `clamp()` of a fluid length (step 220), and nothing else: its build bundles one file of each from source.
  { files: pkgGlob(["refract-json"], "src"), rules: { "no-restricted-imports": ["error", { patterns: adapterPatterns(false, ["dtcg", "css-print"]) }] } },
  // Adapter tests may also use the core root (to build a theme to print).
  { files: pkgGlob(ADAPTERS, "test"), rules: { "no-restricted-imports": ["error", { patterns: adapterPatterns(true) }] } },
  { files: pkgGlob(CSS_FAMILY, "src"), rules: { "no-restricted-imports": ["error", { patterns: adapterPatterns(false, ["css-print"]) }] } },
  { files: pkgGlob(CSS_FAMILY, "test"), rules: { "no-restricted-imports": ["error", { patterns: adapterPatterns(true, ["css-print"]) }] } },
  // The SCSS tests also run it beside the real CSS adapter and over the conformance fixtures, by package name (dev dependencies; its `src` imports neither).
  { files: pkgGlob(["refract-scss"], "test"), rules: { "no-restricted-imports": ["error", { patterns: adapterPatterns(true, ["css-print", "css", "conformance"]) }] } },
  // The styled-components tests build the whole CSS family at once, so they use the SCSS adapter too.
  { files: pkgGlob(["refract-styled-components"], "test"), rules: { "no-restricted-imports": ["error", { patterns: adapterPatterns(true, ["css-print", "css", "scss", "conformance"]) }] } },
  { files: [...pkgGlob(TOOLS, "src"), ...pkgGlob(TOOLS, "test")], rules: { "no-restricted-imports": ["error", { patterns: [
    rx("^@refractkit/(?!core/(adapter|node|query|slots\\.json)$)[^/]+/", TOOL_MSG),
  ] }] } },
  // The starter's tests build the theme to prove it, and the DTCG importer's tests build an export to import back: they may also use core's `/build` (as the adapter tests do).
  // (`refract-migrate`'s tests also read the built model with `/query`, to show which of two entries wins.)
  { files: pkgGlob(["refract-starter", "refract-dtcg-import", "refract-migrate"], "test"), rules: { "no-restricted-imports": ["error", { patterns: [
    rx("^@refractkit/(?!core/(adapter|build|config|query)$)[^/]+/", TOOL_MSG),
  ] }] } },
];
// `refract migrate` checks the theme it wrote by building it (as `refract import` does, step 215a), and loads a JSON theme with core's `parseJson`: it may use `/build` too.
// It writes the 0.2 config from a 0.1 one (step 218): the table of 0.1 options and the config's check are core's, read from `/config`.
// The DTCG importer checks a pin by building the pinned theme and comparing its model with the unpinned import's (step 211b, Q1164): it may use core's `/build` too.
packageBlocks.push({ files: pkgGlob(["refract-dtcg-import", "refract-migrate"], "src"), rules: { "no-restricted-imports": ["error", { patterns: [
  rx("^@refractkit/(?!core/(adapter|build|config|node|query|slots\\.json)$)[^/]+/", TOOL_MSG),
] }] } });
// The private printing package is bundled by the CSS family's builds only: anywhere else the import would stay in the published code and name a package nobody can install.
// (A rule of its own name, so it adds to the blocks above and replaces none. The other adapters are already held to core above.)
packageBlocks.push({ files: ["packages/*/src/**/*.ts", "packages/*/test/**/*.ts"], ignores: [...pkgGlob(ADAPTERS, "src"), ...pkgGlob(ADAPTERS, "test")], rules: { "@typescript-eslint/no-restricted-imports": ["error", { patterns: [
  rx("^@refractkit/css-print(/|$)", "Only the CSS-family adapters and the JSON adapter import `@refractkit/css-print`: it is private, and only their builds bundle it."),
] }] } });
const boundaries = [nodeBan, ...packageBlocks];

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "**/*.d.ts"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    files: ["packages/*/src/**/*.ts", "packages/*/test/**/*.ts"],
    rules: {
      // `_`-prefixed names are deliberate discards (`const { ref: _ref, ...rest } = …`).
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_", caughtErrors: "none" }],
    },
  },
  ...boundaries,
);
