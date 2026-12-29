import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';

// @refractkit/conformance: four entries (the suite, its readers, and the two runner subpaths). Core, the test runners and the dependencies stay outside the bundle.
export default {
  input: { index: 'src/index.ts', readers: 'src/readers.ts', vitest: 'src/vitest.ts', playwright: 'src/playwright.ts' },
  external: [/^@refractkit\/core(\/|$)/, /^node:/, 'vitest', 'playwright-core', 'colorjs.io', 'postcss'],
  output: [
    { dir: 'dist', format: 'cjs', sourcemap: false, exports: 'named', entryFileNames: '[name].cjs', chunkFileNames: '_[name]-[hash].cjs' },
    { dir: 'dist', format: 'esm', sourcemap: false, exports: 'named', entryFileNames: '[name].esm.js', chunkFileNames: '_[name]-[hash].esm.js' }
  ],
  plugins: [typescript({ tsconfig: './tsconfig.build.json' }), terser()]
};
