import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';
import external from 'rollup-plugin-peer-deps-external';

// @refractkit/core, 0.2 clean room. Five entries for now (`/query`: the part queries over a build result, Q902): the public barrel, the adapter entry
// (`@refractkit/core/adapter`: core's output interface and naming helper) and the config entry (`/config`: the config check, grammar and defaults). The `/build` entry is `build()` bound to the subsystems (a theme file does not import it). The cli bundle comes with its own subtask.
const lib = {
  // the node entry is the CLI's loader: Node's own modules and the optional `typescript` stay outside the bundle
  external: [/^node:/, 'typescript'],
  input: {
    index: 'src/index.ts',
    adapter: 'src/adapter.ts',
    config: 'src/config.ts',
    build: 'src/build.ts',
    query: 'src/query.ts',
    options: 'src/options.ts',
    node: 'src/node.ts'
  },
  output: [
    { dir: 'dist', format: 'cjs', sourcemap: false, exports: 'named', entryFileNames: '[name].cjs', chunkFileNames: '_[name]-[hash].cjs' },
    { dir: 'dist', format: 'esm', sourcemap: false, exports: 'named', entryFileNames: '[name].esm.js', chunkFileNames: '_[name]-[hash].esm.js', manualChunks: (id) => (id.endsWith('/messages/codes.ts') ? 'codes' : undefined) }
  ],
  // the codes table is its own chunk and has no side effect: an entry that raises no core code (the adapter entry) does not carry it
  treeshake: { moduleSideEffects: (id) => !id.endsWith('/messages/codes.ts') },
  plugins: [external(), typescript({ tsconfig: './tsconfig.json' }), terser()]
};

// The bin: one CommonJS file with a shebang (`dist/cli/bin.cjs`; the package is `"type": "module"`, so the CommonJS builds are named `.cjs`), its own bundle so no entry above changes. Node built-ins and the project's own modules stay
// external; `import()` stays a real dynamic import in the output (rollup's `dynamicImportInCjs`), which is how a config or a theme loads with Node's type stripping.
const bin = {
  input: { 'cli/bin': 'src/cli/bin.ts' },
  external: [/^node:/, 'child_process', 'module', 'fs', 'os', 'path', 'url', 'typescript'],
  output: { dir: 'dist', format: 'cjs', sourcemap: false, entryFileNames: '[name].cjs', chunkFileNames: '_[name]-[hash].cjs', banner: '#!/usr/bin/env node', dynamicImportInCjs: true },
  plugins: [typescript({ tsconfig: './tsconfig.json', declaration: false, declarationDir: undefined }), terser()]
};

// The worker a watch rebuild loads the theme in (`src/cli/fresh-loader.ts` starts `dist/cli/load-worker.cjs`): its own file, no import of the rest, so it stays a plain module.
const loadWorker = {
  input: { 'cli/load-worker': 'src/cli/load-worker.ts' },
  external: [/^node:/],
  output: { dir: 'dist', format: 'cjs', sourcemap: false, entryFileNames: '[name].cjs', dynamicImportInCjs: true },
  plugins: [typescript({ tsconfig: './tsconfig.json', declaration: false, declarationDir: undefined }), terser()]
};

export default [lib, bin, loadWorker];
