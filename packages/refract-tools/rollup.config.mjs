import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';
import external from 'rollup-plugin-peer-deps-external';

// @theme-registry/refract-tools, 0.2 thin path (the npm name changes with the rename step). Core is a peer dependency, never bundled.
// `index`: the commands as functions. `bin`: the one script core's bin runs as `node dist/bin.js <command> <args>`; CommonJS, so `./node` and `./query` load in the same module format (core's rule).
const peers = [/^@theme-registry\/refract(\/|$)/, /^node:/];
export default [
  {
    input: { index: 'src/index.ts' },
    external: peers,
    output: [
      { dir: 'dist', format: 'cjs', sourcemap: false, exports: 'named', entryFileNames: '[name].cjs.js', chunkFileNames: '_[name]-[hash].cjs.js' },
      { dir: 'dist', format: 'esm', sourcemap: false, exports: 'named', entryFileNames: '[name].esm.js', chunkFileNames: '_[name]-[hash].esm.js' }
    ],
    plugins: [external(), typescript({ tsconfig: './tsconfig.build.json' }), terser()]
  },
  {
    input: { bin: 'src/bin.ts' },
    external: peers,
    output: { dir: 'dist', format: 'cjs', sourcemap: false, entryFileNames: '[name].js', banner: '#!/usr/bin/env node' },
    plugins: [typescript({ tsconfig: './tsconfig.build.json', declaration: false, declarationDir: undefined }), terser()]
  }
];
