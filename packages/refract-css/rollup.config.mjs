import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';
import external from 'rollup-plugin-peer-deps-external';
import { bundleShared } from '../../scripts/bundle-shared.mjs';

// @refractkit/css, 0.2 thin path. One entry; core is a peer dependency, never bundled; the private
// shared printing package is bundled (its declarations are shipped by scripts/ship-shared-types.mjs).
export default {
  input: { index: 'src/index.ts', 'first-paint': 'src/first-paint.ts' },
  external: [/^@refractkit\/core(\/|$)/],
  output: [
    { dir: 'dist', format: 'cjs', sourcemap: false, exports: 'named', entryFileNames: '[name].cjs', chunkFileNames: '_[name]-[hash].cjs' },
    { dir: 'dist', format: 'esm', sourcemap: false, exports: 'named', entryFileNames: '[name].esm.js', chunkFileNames: '_[name]-[hash].esm.js' }
  ],
  plugins: [external(), bundleShared(), typescript({ tsconfig: './tsconfig.build.json' }), terser()]
};
