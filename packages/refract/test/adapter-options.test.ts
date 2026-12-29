// A package adapter's own options schema (`@refractkit/core/options`): what the build checks, and what it leaves to the adapter.
import { describe, expect, it } from "vitest";
import { defineAdapter } from "../src/adapter";
import { arr, bool, choice, num, obj, oneOf, opt, req, str } from "../src/options";
import { build } from "../src/build";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const theme: R = { format: 2, colors: { ink: "#111111" } };
const seen: R[] = [];
const adapter = (options: unknown, name = "mine") =>
  defineAdapter({ name, capabilities: { kinds: ["color"], cascade: "tokens" }, ...(options !== undefined && { options: options as never }), print: (_m, _c, ctx) => (seen.push(ctx.options as R), []) });
const schema = obj({ header: opt(str()), names: opt(oneOf(["path", "identifier"])), "head.er": opt(str()), modes: opt(str()), shadow: opt(oneOf(["soft", "hard"])), files: opt(str()), nested: opt(obj({ depth: opt(num()), label: opt(str()) })), list: opt(arr(str())) });
const run = (instance: R, a = adapter(schema)) => build(theme, { adapters: [{ use: a, ...instance }] } as never);
const lines = (r: { messages: { level: string; code: string; path: string }[] }): string[] => r.messages.filter((m) => m.code !== "config.adapter-unchecked" && m.level !== "note").map((m) => `${m.level}[${m.code}] ${m.path}`);

describe("an instance's options against the adapter's schema", () => {
  it("a wrong value is a shape message at the option, with the adapter's own words", async () => {
    const r = await run({ names: "maybe" });
    const m = r.messages.find((x) => x.path === "adapters[0].names")!;
    expect(m.code).toBe("shape.wrong-form");
    expect(m.problem).toContain('"maybe"');
    expect(m.level).toBe("error");
  });
  it("a typo at the top is config.adapter-option naming the nearest option and the list; a nested one keeps the shape message", async () => {
    const r = await run({ hedaer: "x", nested: { dpeth: 1 } });
    const top = r.messages.find((x) => x.code === "config.adapter-option")!;
    expect(top.path).toBe("adapters[0].hedaer");
    expect(top.problem).toBe('mine takes no option "hedaer"');
    expect(top.fix).toContain('did you mean "header"');
    expect(top.fix).toContain("its options are header, names");
    expect(r.messages.find((x) => x.path === "adapters[0].nested.dpeth")?.code).toMatch(/^shape\./);
  });
  it("a top-level key that needs quoting is still config.adapter-option", async () => {
    const r = await run({ "head.erx": "x" });
    expect(r.messages.find((x) => x.code === "config.adapter-option")?.problem).toBe('mine takes no option "head.erx"');
    expect(lines(await run({ "head.er": "x" }))).toEqual([]);
  });
  it("skip beside a schema is core's: never an unknown key, and what it holds is checked by core", async () => {
    expect(lines(await run({ skip: ["gradient"] }))).toEqual([]);
    expect(lines(await run({ skip: ["colour"] }))).toEqual(["error[adapter.skip-unknown] adapters[0].skip"]);
  });
  it("the keys core owns never reach the schema", async () => {
    seen.length = 0;
    const r = await build(theme, { adapters: [{ use: adapter(obj({ header: opt(str()) })), name: "x", out: "x", minify: true, banner: "b", skip: [], tokens: "all", header: "h" }] } as never);
    expect(lines(r)).toEqual([]);
    expect(seen).toEqual([{ skip: [], header: "h" }]); // `skip` is the one core key an adapter still reads in `ctx.options`; the schema never sees it
  });
  it("an adapter named by a package-shaped string `use` is checked the same", async () => {
    const r = await build(theme, { adapters: [{ use: "acme-mine", hedaer: 1 }] } as never, { adapters: { "acme-mine": adapter(schema) } } as never);
    expect(r.messages.find((x) => x.code === "config.adapter-option")?.path).toBe("adapters[0].hedaer");
    expect(r.messages.some((x) => x.code === "config.adapter-unchecked")).toBe(false);
  });
  it("a bare node is a required key; opt() makes it optional", async () => {
    const a = adapter(obj({ must: bool(), maybe: opt(bool()), req: req(bool()) }));
    const r = await run({}, a);
    expect(lines(r)).toEqual(["error[shape.missing-key] adapters[0].must", "error[shape.missing-key] adapters[0].req"]);
  });
});

describe("core's built-in option shapes are not applied to a package adapter's keys", () => {
  it("modes, shadow and files take what the adapter's schema says", async () => {
    const own = adapter(obj({ modes: opt(str()), shadow: opt(oneOf(["soft", "hard"])), files: opt(str()), prefix: opt(str()), sourceMap: opt(str()), values: opt(str()) }));
    const r = await run({ modes: "x", shadow: "soft", files: "many", prefix: "p", sourceMap: "m", values: "baked" }, own);
    expect(lines(r)).toEqual([]);
    expect(r.messages.some((m) => m.code === "build.not-yet")).toBe(false); // core's not-yet notes are for the built-ins' keys
    const bad = await run({ shadow: "inherit" }, own);
    expect(bad.messages.find((m) => m.path === "adapters[0].shadow")?.code).toBe("shape.wrong-form");
  });
});

describe("an options that is not a schema is the adapter's mistake, and says so", () => {
  it("a plain object", async () => {
    const r = await run({}, adapter({ header: "string" }));
    const m = r.messages.find((x) => x.code === "adapter.failed")!;
    expect(m.problem).toContain("not a schema made with obj() from @refractkit/core/options");
    expect(m.fix).toContain("adapter's author");
    expect(m.problem).not.toContain("is not a function");
  });
  it("a root that is not an object schema", async () => {
    const r = await run({}, adapter(str()));
    expect(r.messages.find((x) => x.code === "adapter.failed")!.problem).toContain("not an object schema");
  });
});

describe("choice from @refractkit/core/options", () => {
  const either = choice([[{ type: "string" }, oneOf(["a", "b"])], [{ type: "object" }, obj({ n: num() })]], { expect: "a name or an object" });
  it("a two-case choice accepts a value of either branch and refuses a value no test holds", async () => {
    const a = adapter(obj({ pick: opt(either) }));
    expect(lines(await run({ pick: "a" }, a))).toEqual([]);
    expect(lines(await run({ pick: { n: 1 } }, a))).toEqual([]);
    const bad = (await run({ pick: 3 }, a)).messages.filter((m) => m.level === "error");
    expect(bad).toHaveLength(1);
    expect(bad[0]).toMatchObject({ code: "shape.no-branch", path: "adapters[0].pick" });
    expect(bad[0]!.problem).toContain("a name or an object");
    expect(lines(await run({ pick: "c" }, a))).toEqual(["error[shape.wrong-form] adapters[0].pick"]);
  });
});
