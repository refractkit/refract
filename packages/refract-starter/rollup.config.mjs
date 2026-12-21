import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';
import external from 'rollup-plugin-peer-deps-external';

// @theme-registry/refract-starter, 0.2 (the npm name changes with the rename step). One entry; core is a peer dependency, never bundled.
export default {
  input: { index: 'src/index.ts', templates: 'src/templates.ts' },
  external: [/^node:/, /^@theme-registry\/refract(\/|$)/],
  output: [
    { dir: 'dist', format: 'cjs', sourcemap: false, exports: 'named', entryFileNames: '[name].cjs.js', chunkFileNames: '_[name]-[hash].cjs.js' },
    { dir: 'dist', format: 'esm', sourcemap: false, intro: 'const __dirname = decodeURIComponent(new URL(".", import.meta.url).pathname);', exports: 'named', entryFileNames: '[name].esm.js', chunkFileNames: '_[name]-[hash].esm.js' }
  ],
  plugins: [external(), typescript({ tsconfig: './tsconfig.build.json' }), terser()]
};
