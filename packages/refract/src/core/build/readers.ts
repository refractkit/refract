// The model registry (step 152): which build made a model, and its value reader. Its own module so an entry that only reads a finished model (`./query`,
// the adapter's `core`) does not carry the values stage; `values.ts` registers and re-exports.
import type { ValuesQuery } from "../subsystem.js";
import type { Computed, ThemeModel } from "../model/types.js";

type Combo = Readonly<Record<string, string | boolean>>;
type At = (path: string, modes?: Combo, width?: number) => Computed | undefined;
const READERS = new WeakMap<object, At>();
/**
 * The value of a token of the theme's model under any combination of modes (the others at their defaults), computed on the first ask and kept; with `width` (px), at that viewport width: its `at` entries
 * hold there (min inclusive, max exclusive) and what it reads is read there too. Undefined where the value cannot be known; throws on a model the build did not make.
 */
export const valueAt = (model: ThemeModel, path: string, modes: Combo = {}, width?: number): Computed | undefined => readerOf(model)(path, modes, width);
/** The reader of a model the build made; throws on another (an adapter is handed core's helpers for the model core built). */
export function readerOf(model: ThemeModel): At {
  const read = READERS.get(model);
  if (read === undefined) throw new Error("valueAt: this model was not built by the build that gave you these helpers; read the model you were handed, not a copy of it");
  return read;
}
/** Ties `valueAt` of a model to the values stage that made it. */
export const registerValues = (model: ThemeModel, at: At, query?: ValuesQuery): void => {
  READERS.set(model, at);
  if (query) QUERIES.set(model, query);
};
/** A copy of a model the build made keeps its values, each through `map`; any other object is left alone. */
export const copyValues = (from: object, to: object, map: (v: unknown) => unknown): void => {
  const read = READERS.get(from);
  if (read === undefined) return;
  READERS.set(to, (path, modes, width) => map(read(path, modes, width)) as Computed | undefined);
  const query = QUERIES.get(from);
  if (query) QUERIES.set(to, query);
};
const QUERIES = new WeakMap<object, ValuesQuery>();
/** What the values stage saw for a finished model of a build (the theme's, or a brand's): the second argument of `runChecks` and `runAudits`, so an audit run on the result of `build()` reads the same values the build reports do. */
export const valuesOf = (model: ThemeModel): ValuesQuery | undefined => QUERIES.get(model);
