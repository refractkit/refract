// The function and kind tables of core and the subsystems, as the evaluator, the generators and the values stage are given them: one place that merges them (the registry check has made the names unique).
import type { FunctionTable, KindTable } from "./evaluate.js";
import type { KindSpec, Subsystem } from "../subsystem.js";

/** The functions of these owners, merged. */
export const functionsOf = (owners: readonly Pick<Subsystem, "functions">[]): FunctionTable => Object.assign({}, ...owners.map((s) => s.functions ?? {})) as FunctionTable;

/** Core's and the subsystems' functions and kinds (a kind under its own name and its model name). */
export function tablesOf(all: readonly Subsystem[]): { functions: FunctionTable; kinds: KindTable; kindOf: (name: string) => KindSpec | undefined } {
  const kinds = Object.assign({}, ...all.map((s) => s.kinds ?? {})) as KindTable;
  const byName = new Map<string, KindSpec>();
  for (const [k, spec] of Object.entries(kinds)) byName.set(spec.model ?? k, spec).set(k, spec);
  return { functions: functionsOf(all), kinds, kindOf: (n) => byName.get(n) };
}
export type Tables = ReturnType<typeof tablesOf>;
