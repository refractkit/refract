import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';
import external from 'rollup-plugin-peer-deps-external';

// @refractkit/dtcg-import: one entry; core and @refractkit/dtcg are external, never bundled (R-IN-7: an importer needs no Refract internals).
export default {
  input: { index: 'src/index.ts' },
  external: [/^@theme-registry\/refract(\/|$)/, /^@refractkit\/dtcg$/],
  output: [
    { dir: 'dist', format: 'cjs', sourcemap: false, exports: 'named', entryFileNames: '[name].cjs.js', chunkFileNames: '_[name]-[hash].cjs.js' },
    { dir: 'dist', format: 'esm', sourcemap: false, exports: 'named', entryFileNames: '[name].esm.js', chunkFileNames: '_[name]-[hash].esm.js' }
  ],
  plugins: [external(), typescript({ tsconfig: './tsconfig.build.json' }), terser()]
};
