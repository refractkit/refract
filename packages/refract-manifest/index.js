// The `@refractkit/manifest` stub. Importing this package, or any path under it, throws: the real manifest is
// the folder `refract init` links under this name (ADR 0005, ADR 0006 decision 3). Refract publishes the stub so
// that a peer dependency npm or pnpm installs by itself fails loudly with the fix, and nobody else can publish
// under the name.
// The default export exists so that a static `import x from "@refractkit/manifest/components/button"` links, and the
// throw below is what the user sees (without it Node stops at link time with a SyntaxError about the missing export).
export default undefined;
throw new Error("link your theme's manifest: run `refract init`");
