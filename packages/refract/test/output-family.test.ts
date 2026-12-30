// Step 154 (M2.1.T4.S1): `capabilities.family` (ADR 0010 d10, Q261, Q820): one member of the CSS family writes the files its members would all write alike.
import { describe, expect, it } from "vitest";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter";
import { build } from "../src/build";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const THEME: R = {
  format: 2,
  colors: { ink: "#111111", paper: "#ffffff" },
  components: { button: { axes: { kind: ["solid", "soft"] }, parts: { root: { css: { color: { ref: "colors.ink" } } }, icon: { css: { color: { ref: "colors.paper" } } } } } },
};
const CLASSES = { "button.root": "df-button", "button.icon": "df-button-icon" };
/** A member of the family (unless `extra` says otherwise): its own sheet, the class strings, and its own `derivations.js` when it is first, as SCSS and styled-components will. */
const member = (name: string, file: string, seen: string[] = [], extra: R = { family: "css" }) =>
  defineAdapter({
    name,
    capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers", ...extra } as never,
    exports: () => ({ [`./${file}`]: file }),
    markup: () => ({ classes: CLASSES }),
    print: (_m, _c, ctx) => {
      seen.push(`${ctx.theme}/${ctx.name}:${ctx.first}`);
      return [{ path: file, contents: name }, ...(ctx.first ? [{ path: "derivations.js", contents: "data", role: "derivations" as const }] : [])];
    },
  });
const holders = (r: { outputs: R }, file: string): string[] => Object.keys(r.outputs).filter((k) => file in r.outputs[k]);
const errors = (r: { messages: { level: string; code: string; problem: string }[] }) => r.messages.filter((m) => m.level === "error").map((m) => `${m.code}: ${m.problem}`);

describe("the first instance of the family writes the shared files", () => {
  for (const order of [["scss", "css"], ["css", "scss"]])
    it(`${order.join(" before ")}: first, the helpers, the runtime and derivations.js are ${order[0]}'s alone`, async () => {
      const seen: string[] = [];
      const by: R = { css: member("css", "theme.css", seen), scss: member("scss", "_index.scss", seen) };
      const r = await build(THEME, { prefix: "df", adapters: order.map((x) => ({ use: by[x!], out: x })) } as never);
      expect(errors(r)).toEqual([]);
      expect(seen.map((x) => x.split("/")[1]).sort()).toEqual([`${order[0]}:true`, `${order[1]}:false`].sort());
      for (const f of ["_runtime.js", "index.js", "components/button.js", "derivations.js"]) expect(holders(r, f), f).toEqual([order[0]]);
    });
  it("alone, a member of any name gets the shared files and class strings (the real css adapter: refract-css/test/family.test.ts)", async () => {
    const one = async (name: string, file: string) => {
      const r = await build(THEME, { prefix: "df", adapters: [{ use: member(name, file) }] } as never);
      expect(errors(r)).toEqual([]);
      const { [file]: _own, ...shared } = r.outputs[name] as R;
      return { shared, components: JSON.parse((r as unknown as R).files["manifest.json"])["components"] };
    };
    const css = await one("css", "theme.css");
    expect(Object.keys(css.shared)).toContain("_runtime.js");
    expect(JSON.stringify(css.components)).toContain("df-button-icon");
    expect(await one("scss", "_index.scss")).toEqual(css);
  });
  it("two instances of one member: the first only", async () => {
    const seen: string[] = [];
    const css = member("css", "theme.css", seen);
    const r = await build(THEME, { prefix: "df", adapters: [{ use: css }, { use: css, name: "dark" }] } as never);
    expect(seen).toEqual([`${seen[0]!.split("/")[0]}/css:true`, `${seen[0]!.split("/")[0]}/dark:false`]);
    expect(holders(r, "derivations.js")).toEqual(["css"]);
  });
  it("an instance `instances` leaves out still counts as first", async () => {
    const seen: string[] = [];
    await build(THEME, { prefix: "df", adapters: [{ use: member("css", "theme.css", seen) }, { use: member("scss", "_index.scss", seen) }] } as never, { instances: ["scss"] });
    expect(seen.map((x) => x.split("/")[1])).toEqual(["scss:false"]);
  });
  it("counts per theme: a member that builds another theme does not take the place of this one's", async () => {
    const seen: string[] = [];
    const config = { prefix: "df", themes: [{ name: "a", theme: "./a.ts", out: "a" }, { name: "b", theme: "./b.ts", out: "b" }], adapters: [{ use: member("css", "theme.css", seen), theme: "a" }, { use: member("scss", "_index.scss", seen), theme: "b" }] };
    const a = await build(THEME, config as never, { theme: "a" });
    const b = await build(THEME, config as never, { theme: "b" });
    expect([...errors(a), ...errors(b)]).toEqual([]);
    expect(seen).toEqual(["a/css:true", "b/scss:true"]);
  });
  it("a member without class strings can be first: it prints derivations.js, and the next member with class strings the helpers", async () => {
    const bare = defineAdapter({ name: "bare", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers", family: "css" }, print: (_m, _c, ctx) => (ctx.first ? [{ path: "derivations.js", contents: "data", role: "derivations" as const }] : []) });
    const r = await build(THEME, { prefix: "df", adapters: [{ use: bare, out: "b" }, { use: member("scss", "_index.scss"), out: "s" }] } as never);
    expect(errors(r)).toEqual([]);
    expect([holders(r, "derivations.js"), holders(r, "_runtime.js")]).toEqual([["bare"], ["scss"]]);
  });
  it("a first member that fails stays first: the build has its error and no derivations.js, and the others print", async () => {
    const r = await build(THEME, { prefix: "df", adapters: [{ use: member("css", "theme.css", [], { family: "css", kinds: ["length"] }), out: "c" }, { use: member("scss", "_index.scss"), out: "s" }] } as never);
    expect(errors(r).every((e) => e.startsWith("adapter.capability"))).toBe(true);
    expect(errors(r).length).toBeGreaterThan(0);
    expect([holders(r, "_index.scss"), holders(r, "derivations.js")]).toEqual([["scss"], []]);
  });
  it("an adapter without a family keeps its own first beside one with it", async () => {
    const seen: string[] = [];
    await build(THEME, { prefix: "df", adapters: [{ use: member("css", "theme.css", seen) }, { use: member("other", "other.txt", seen, {}), out: "o" }] } as never);
    expect(seen.map((x) => x.split("/")[1]).sort()).toEqual(["css:true", "other:true"]);
  });
  it("a member writes the helpers before an adapter outside the family that also gives class strings, whatever the order", async () => {
    const r = await build(THEME, { prefix: "df", adapters: [{ use: member("other", "other.txt", [], {}), out: "o" }, { use: member("scss", "_index.scss"), out: "s" }] } as never);
    expect(errors(r)).toEqual([]);
    expect(holders(r, "_runtime.js")).toEqual(["scss"]);
  });
});

describe("defineAdapter checks the family", () => {
  it("another family, and a family on a token adapter, throw", () => {
    expect(() => member("less", "x.less", [], { family: "scss" })).toThrow(`less's family is "scss"; the one family is "css"`);
    expect(() => member("less", "x.less", [], { family: null })).toThrow(`less's family is null`);
    expect(() => member("t", "t.txt", [], { cascade: "tokens", family: "css" })).toThrow("t is a token adapter");
  });
});
