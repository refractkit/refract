// Compiled against the built `dist` through the package exports by test/adapter-types.test.ts: `ctx.options` is typed from the adapter's own options schema, exactly.
import { defineAdapter } from "@refractkit/core/adapter";
import type { Adapter, AdapterSpec, PrintContext } from "@refractkit/core/adapter";
import { choice, num, obj, opt, str } from "@refractkit/core/options";
import type { ChoiceTest } from "@refractkit/core/options";

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const same = <A, B>(_: Equal<A, B>): void => {};

export const typed = defineAdapter({
  name: "toy",
  capabilities: { kinds: ["color"], cascade: "tokens" },
  options: obj({ header: opt(str()), depth: num() }),
  print(_model, _core, ctx) {
    same<typeof ctx.options, { header?: string | undefined; depth: number } & { readonly skip?: readonly string[] }>(true);
    same<typeof ctx.options.header, string | undefined>(true);
    same<typeof ctx.options.depth, number>(true);
    same<typeof ctx.options.skip, readonly string[] | undefined>(true);
    // @ts-expect-error `nope` is not in the schema
    void ctx.options.nope;
    return [{ path: "a.txt", contents: ctx.options.header ?? "" }];
  },
  exports(_model, _core, ctx) {
    same<typeof ctx.options.depth, number>(true);
    void ctx.options;
    return { ".": "a.txt" };
  },
  markup(_model, _core, ctx) {
    same<typeof ctx.options.header, string | undefined>(true);
    void ctx.options;
    return {};
  },
});
export const asAdapter: Adapter = typed;

// no schema: the plain record, as before
export const plain = defineAdapter({
  name: "plain",
  capabilities: { kinds: ["color"], cascade: "tokens" },
  print(_model, _core, ctx) {
    same<typeof ctx.options, Readonly<Record<string, unknown>>>(true);
    return [{ path: "a.txt", contents: String(ctx.options["whatever"]) }];
  },
});

// a spec annotated with the bare type: the plain record too, not `unknown`
export const bare: AdapterSpec = {
  name: "bare",
  capabilities: { kinds: ["color"], cascade: "tokens" },
  print(_model, _core, ctx) {
    same<typeof ctx.options, Readonly<Record<string, unknown>>>(true);
    return [{ path: "a.txt", contents: String(ctx.options["whatever"]) }];
  },
};
export const fromBare = defineAdapter(bare);

// a helper that takes the bare context accepts a typed one
export const helper = (ctx: PrintContext): string => ctx.out;

// a schema root that is not an object is a compile error
export const notObject = defineAdapter({
  name: "bad",
  capabilities: { kinds: ["color"], cascade: "tokens" },
  // @ts-expect-error the root of `options` is an obj
  options: str(),
  print: () => [],
});

// `choice` comes from ./options, with the public tests only
export const test: ChoiceTest = { type: "string" };
export const either = choice([[test, str()], [{ has: ["n"], only: true }, obj({ n: num() })]], { expect: "text or { n }" });
// @ts-expect-error `else` is not a public test
export const noElse = choice([[{ else: true }, str()]]);
