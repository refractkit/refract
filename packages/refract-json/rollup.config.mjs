import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';
import external from 'rollup-plugin-peer-deps-external';
import ts from 'typescript';

// The value shapes are DTCG 2025.10's, written once in the DTCG adapter, and a fluid length's `clamp()` is the CSS family's, written once in the private shared printing package. No adapter depends
// on another, so the bundle takes those two files from their source (they import types only, or nothing) and keeps what this adapter reads; both packages are dev dependencies, for the types and the
// tests. Any other import from them fails the build.
const files = new Map([
  ['@refractkit/dtcg', fileURLToPath(new URL('../refract-dtcg/src/shapes.ts', import.meta.url))],
  // the one file `shapes.ts` imports: the colour conversion of the way back, which this adapter does not read (it is shaken out)
  ['./colour-spaces.js', fileURLToPath(new URL('../refract-dtcg/src/colour-spaces.ts', import.meta.url))],
  ['@refractkit/css-print', fileURLToPath(new URL('../css-print/src/fluid.ts', import.meta.url))]
]);
const bundleFiles = () => ({
  name: 'bundle-files',
  resolveId: (source) => (files.has(source) ? { id: files.get(source), moduleSideEffects: false } : null),
  load(id) {
    if (![...files.values()].includes(id)) return null;
    this.addWatchFile(id);
    return ts.transpileModule(readFileSync(id, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText;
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
  plugins: [external(), bundleFiles(), typescript({ tsconfig: './tsconfig.build.json' }), terser()]
};
