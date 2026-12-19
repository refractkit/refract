import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';
import external from 'rollup-plugin-peer-deps-external';

// @theme-registry/refract-css, 0.2 thin path (the npm name changes with the rename step). One entry; core is a peer dependency, never bundled.
export default {
  input: { index: 'src/index.ts', 'first-paint': 'src/first-paint.ts' },
  external: [/^@theme-registry\/refract(\/|$)/],
  output: [
    { dir: 'dist', format: 'cjs', sourcemap: false, exports: 'named', entryFileNames: '[name].cjs.js', chunkFileNames: '_[name]-[hash].cjs.js' },
    { dir: 'dist', format: 'esm', sourcemap: false, exports: 'named', entryFileNames: '[name].esm.js', chunkFileNames: '_[name]-[hash].esm.js' }
  ],
  plugins: [external(), typescript({ tsconfig: './tsconfig.build.json' }), terser()]
};
