export { goldenDir, golden } from "./paths.ts";

/** The two expected manifest packages: the full build and the CSS-only build. */
export const GOLDEN_VARIANTS = ["full", "css-only"] as const;
export * from "./compare/index.ts";
export * from "./padding-sets.ts";
export { validate as validateSchema } from "./schema-check.ts";
export * from "./constructs.ts";
export * from "./constructs-files.ts";
export * from "./expect-constructs.ts";
