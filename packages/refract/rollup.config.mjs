import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';
import external from 'rollup-plugin-peer-deps-external';

// @theme-registry/refract, 0.2 clean room. Two entries for now: the public barrel and the adapter entry
// (`@theme-registry/refract/adapter`: core's output interface and naming helper). The build layer and the cli bundle come with their own subtasks.
export default {
  input: {
    index: 'src/index.ts',
    adapter: 'src/adapter.ts'
  },
  output: [
    { dir: 'dist', format: 'cjs', sourcemap: false, exports: 'named', entryFileNames: '[name].cjs.js', chunkFileNames: '_[name]-[hash].cjs.js' },
    { dir: 'dist', format: 'esm', sourcemap: false, exports: 'named', entryFileNames: '[name].esm.js', chunkFileNames: '_[name]-[hash].esm.js' }
  ],
  plugins: [external(), typescript({ tsconfig: './tsconfig.json' }), terser()]
};
