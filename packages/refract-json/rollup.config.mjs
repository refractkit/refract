import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';
import external from 'rollup-plugin-peer-deps-external';
import ts from 'typescript';

// The value shapes are DTCG 2025.10's, written once in the DTCG adapter. No adapter depends on another, so the bundle takes that one file from its source (it imports types only)
// and keeps what this adapter reads; `@refractkit/dtcg` is a dev dependency, for the types and the tests. Any other import from the DTCG adapter fails the build.
const shapes = fileURLToPath(new URL('../refract-dtcg/src/shapes.ts', import.meta.url));
const bundleShapes = () => ({
  name: 'bundle-dtcg-shapes',
  resolveId: (source) => (source === '@refractkit/dtcg' ? { id: shapes, moduleSideEffects: false } : null),
  load(id) {
    if (id !== shapes) return null;
    this.addWatchFile(shapes);
    return ts.transpileModule(readFileSync(shapes, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText;
  }
});

// @refractkit/json. One entry; core is a peer dependency, never bundled.
export default {
  input: { index: 'src/index.ts' },
  external: [/^@refractkit\/core(\/|$)/],
  output: [
    { dir: 'dist', format: 'cjs', sourcemap: false, exports: 'named', entryFileNames: '[name].cjs', chunkFileNames: '_[name]-[hash].cjs' },
    { dir: 'dist', format: 'esm', sourcemap: false, exports: 'named', entryFileNames: '[name].esm.js', chunkFileNames: '_[name]-[hash].esm.js' }
  ],
  plugins: [external(), bundleShapes(), typescript({ tsconfig: './tsconfig.build.json' }), terser()]
};
