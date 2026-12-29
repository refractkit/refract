import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';
import { coreRange } from './scripts/core-range.mjs';

// `__CORE_RANGE__` is this package's own published peer range on core, written into the bundle (no hand-kept constant)
const range = { name: 'core-range', transform: (code) => (code.includes('__CORE_RANGE__') ? { code: code.replaceAll('__CORE_RANGE__', JSON.stringify(coreRange())), map: null } : null) };

// @refractkit/next: one entry. Node's own modules and Next stay outside the bundle; core is found at run time from the app, never bundled.
export default {
  input: { index: 'src/index.ts' },
  external: [/^node:/, 'next', /^webpack/, /^@refractkit\/core/],
  output: [
    { dir: 'dist', format: 'cjs', sourcemap: false, exports: 'named', entryFileNames: '[name].cjs', chunkFileNames: '_[name]-[hash].cjs' },
    { dir: 'dist', format: 'esm', sourcemap: false, exports: 'named', entryFileNames: '[name].esm.js', chunkFileNames: '_[name]-[hash].esm.js' }
  ],
  plugins: [typescript({ tsconfig: './tsconfig.build.json' }), range, terser()]
};
