// The builders of `@refractkit/core/options` take the node arguments an options object needs, none of core's own hooks (compiled by test/options-types.test.ts).
import { arr, lit, num, obj, oneOf, req, rec, str } from "../../dist/options";

const refine = () => [];
// @ts-expect-error `refine` is core's own hook
export const a = obj({ a: str() }, { refine });
// @ts-expect-error `skipForm` is core's own hook
export const b = obj({ a: str() }, { skipForm: () => true });
// @ts-expect-error `msg` can name any core code
export const c = str({ msg: () => ({ problem: "p" }) });
// @ts-expect-error `patternMsg` can name any core code
export const d = str({ pattern: /x/, patternMsg: () => ({ problem: "p" }) });
// @ts-expect-error no second argument
export const e = lit("x", { msg: () => ({ problem: "p" }) });
// @ts-expect-error no second argument
export const f = oneOf(["a"], { msg: () => ({ problem: "p" }) });
// @ts-expect-error no `rangeMsg`
export const g = num({ rangeMsg: () => ({ problem: "p" }) });
// @ts-expect-error no second argument
export const h = arr(str(), { minItems: { n: 1, msg: { problem: "p" } } });
// @ts-expect-error no `refine`
export const i = rec(str(), str(), { refine });
// @ts-expect-error no `tsOptional`
export const j = req(str(), "fix", { tsOptional: true });
