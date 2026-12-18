import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';
import external from 'rollup-plugin-peer-deps-external';

// @theme-registry/refract, 0.2 clean room. Four entries for now: the public barrel, the adapter entry
// (`@theme-registry/refract/adapter`: core's output interface and naming helper) and the config entry (`/config`: the config check, grammar and defaults). The `/build` entry is `build()` bound to the subsystems (a theme file does not import it). The cli bundle comes with its own subtask.
export default {
  input: {
    index: 'src/index.ts',
    adapter: 'src/adapter.ts',
    config: 'src/config.ts',
    build: 'src/build.ts'
  },
  output: [
    { dir: 'dist', format: 'cjs', sourcemap: false, exports: 'named', entryFileNames: '[name].cjs.js', chunkFileNames: '_[name]-[hash].cjs.js' },
    { dir: 'dist', format: 'esm', sourcemap: false, exports: 'named', entryFileNames: '[name].esm.js', chunkFileNames: '_[name]-[hash].esm.js' }
  ],
  plugins: [external(), typescript({ tsconfig: './tsconfig.json' }), terser()]
};
