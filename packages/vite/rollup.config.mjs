import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';

// @refractkit/vite: one entry. Node's own modules and Vite stay outside the bundle; core is found at run time from the app, never bundled.
export default {
  input: { index: 'src/index.ts' },
  external: [/^node:/, 'vite'],
  output: [
    { dir: 'dist', format: 'cjs', sourcemap: false, exports: 'named', entryFileNames: '[name].cjs', chunkFileNames: '_[name]-[hash].cjs' },
    { dir: 'dist', format: 'esm', sourcemap: false, exports: 'named', entryFileNames: '[name].esm.js', chunkFileNames: '_[name]-[hash].esm.js' }
  ],
  plugins: [typescript({ tsconfig: './tsconfig.build.json' }), terser()]
};
