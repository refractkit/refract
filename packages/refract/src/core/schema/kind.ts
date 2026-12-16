import { atomic, choice, def } from "./builder.js";
import type { Case, ChoiceOptions, DefNode, SchemaNode } from "./builder.js";

/**
 * A value kind (A0002 decisions 5 and 6): a name, its ordered cases and its atomic `def` node. The caller orders the
 * cases: scalar cases, then the shared cases (references, `join`, …), then extra structured cases. A slot picks a
 * kind by name; there is no registry here (the subsystems register their kinds). `T` is the type of the data the
 * kind accepts, written by the caller (the cases are a runtime table, so it can't be inferred from them).
 */
export interface Kind<T = unknown> {
  readonly name: string;
  readonly cases: readonly Case[];
  readonly expect?: string;
  readonly typeHint?: ChoiceOptions["typeHint"];
  readonly node: DefNode<T>;
}

export function kind<T = unknown>(name: string, cases: readonly Case[], o: ChoiceOptions = {}): Kind<T> {
  const node = atomic(def<T>(name, () => choice(cases, o) as SchemaNode<T>));
  return { name, cases, expect: o.expect, typeHint: o.typeHint, node };
}
