// Lint for the workspace packages' sources and tests. Typecheck (`pnpm typecheck`) stays the type gate; this
// catches what types don't: unused code, unsafe patterns, mistakes typescript-eslint knows about.
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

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
);
