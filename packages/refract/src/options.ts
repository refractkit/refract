// `@refractkit/core/options`: the builder a package adapter writes its options schema with (`AdapterSpec.options`), so the build checks the instance's options as it checks a built-in's:
// the same messages, `config.adapter-option` for a key the adapter doesn't take. Only what an options object needs: the builders take the node arguments and a few plain limits, none of core's own hooks.
//
//   import { defineAdapter } from "@refractkit/core/adapter";
//   import { obj, oneOf, opt, str } from "@refractkit/core/options";
//   const options = obj({ names: opt(oneOf(["path", "identifier"])), header: opt(str()) });   // a bare node (`header: str()`) is a required key
//   defineAdapter({ name: "mine", capabilities, options, print });                            // ctx.options is typed from the schema, no cast
//
// Frozen with the output interface: an export changes or goes only in a minor 0.x release with a migration note.
import { arr as arrNode, bool, lit as litNode, num as numNode, obj as objNode, oneOf as oneOfNode, opt, rec as recNode, choice as choiceNode, req as reqNode, str as strNode, unknown } from "./core/schema/builder.js";
import type { AnyNode, ArrNode, BoolNode, ChoiceNode, Infer, LitNode, NumNode, ObjNode, OneOfNode, Prop, StrNode, UnknownNode } from "./core/schema/builder.js";

/** The node types an options schema is made of, and the type a node accepts. */
export type { AnyNode, ArrNode, BoolNode, ChoiceNode, Infer, LitNode, NumNode, ObjNode, OneOfNode, Prop, StrNode, UnknownNode };

/** A string; `pattern` limits its form. */
export const str: (o?: { pattern?: RegExp; what?: string }) => StrNode = strNode;
/** A number; `int`, `min`, `max` and `gt` (above) limit it. */
export const num: (o?: { int?: true; gt?: number; min?: number; max?: number }) => NumNode = numNode;
/** `true` or `false`. */
export { bool };
/** Anything. */
export { unknown };
/** One value. */
export const lit: <const V extends string | number | boolean>(value: V) => LitNode<V> = litNode;
/** One of a list of strings or numbers. */
export const oneOf: <const V extends string | number>(values: readonly V[]) => OneOfNode<V> = oneOfNode;
/** The tests of a `choice` case: the value's JSON type, or an object that has one of the keys (`only`: and no other). */
export type ChoiceTest = { type: "string" | "number" | "boolean" | "object" | "array" | "null" } | { has: readonly string[]; only?: true };
/** An ordered table of [test, node]: the first test that holds names the branch; none holds is one issue with `expect` (what was expected). */
export const choice: <const C extends readonly (readonly [ChoiceTest, AnyNode])[]>(cases: C, o?: { expect?: string }) => ChoiceNode<Infer<C[number][1]>> = choiceNode;
/** A list whose items are `item`. */
export const arr: <N extends AnyNode>(item: N) => ArrNode<Infer<N>> = arrNode;
/** An object with the keys written: a bare node is a required key, `opt(node)` an optional one, and a key not written is an error naming the nearest. */
export const obj: <P extends Record<string, AnyNode | Prop>>(props: P) => ReturnType<typeof objNode<P>> = objNode;
/** A map: any key `key` accepts, each value `value`. */
export const rec: <V extends AnyNode>(key: AnyNode, value: V) => ObjNode<Record<string, Infer<V>>> = recNode;
/** Marks a key optional. */
export { opt };
/** Marks a key required (a bare node in `obj` is required already); `hint` is the fix text when it is missing. */
export const req: <N extends AnyNode>(node: N, hint?: string) => Prop<N, false, false> = reqNode as never;
