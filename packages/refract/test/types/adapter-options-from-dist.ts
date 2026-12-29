// Compiled against the built `dist` through the package exports by test/adapter-types.test.ts: `ctx.options` is typed from the adapter's own options schema.
import { defineAdapter } from "@refractkit/core/adapter";
import { choice, obj, opt, str } from "@refractkit/core/options";

export const typed = defineAdapter({
  name: "toy",
  capabilities: { kinds: ["color"], cascade: "tokens" },
  options: obj({ header: opt(str()) }),
  print(_model, _core, ctx) {
    const header: string | undefined = ctx.options.header;
    // @ts-expect-error `nope` is not in the schema
    void ctx.options.nope;
    return [{ path: "a.txt", contents: header ?? "" }];
  },
  exports(_model, _core, ctx) {
    const header: string | undefined = ctx.options.header;
    return { ".": header ?? "a.txt" };
  },
});

// no schema: ctx.options is the plain record, as before
export const plain = defineAdapter({
  name: "plain",
  capabilities: { kinds: ["color"], cascade: "tokens" },
  print(_model, _core, ctx) {
    const any: unknown = ctx.options["whatever"];
    return [{ path: "a.txt", contents: String(any) }];
  },
});

// `choice` comes from ./options too
export const either = choice([[{ type: "string" }, str()], [{ type: "number" }, str()]], { expect: "text" });
