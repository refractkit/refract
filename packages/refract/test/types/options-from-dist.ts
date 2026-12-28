// Compiled against the built `dist/options` by test/options-types.test.ts, with `declaration: true`: a schema file that imports only `@refractkit/core/options` can export its schema.
import { arr, bool, lit, num, obj, oneOf, opt, rec, req, str, unknown } from "../../dist/options";
import type { AnyNode, Infer, ObjNode, Prop, StrNode } from "../../dist/options";

export const options = obj({
  header: opt(str({ pattern: /^[a-z]+$/ })),
  names: opt(oneOf(["path", "identifier"])),
  depth: opt(num({ int: true, min: 0 })),
  must: req(bool()),
  required: str(),
  list: opt(arr(str())),
  map: opt(rec(str(), num())),
  mode: opt(lit("x")),
  free: opt(unknown()),
  nested: opt(obj({ label: opt(str()) })),
});
export type Options = Infer<typeof options>;
export const sample: Options = { must: true, required: "a", names: "path", nested: { label: "x" } };
// @ts-expect-error `must` and `required` are required keys
export const missing: Options = { names: "path" };
export const asNode: AnyNode = options;
export const asObject: ObjNode<Options> = options;
export const asString: StrNode = str();
export const prop: Prop = opt(str());
