// A theme that built with 0.2.2 builds the same: where a name added after it meets one the theme uses, the older meaning stays.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const base = {
  format: 2,
  colors: { ink: "#000000", strong: "#111111", 2: "#222222", auto: "#333333", "from-font": "#444444" },
  layout: { spacing: { md: 8 }, sizes: { md: 200 } },
  borders: { width: { thin: 1, strong: 5 }, radius: { md: 6 } },
};
const roots = { format: 2, colors: { ink: "#000000" }, borders: { width: { base: 1, s: 2, e: 3 }, radius: { base: 4, s: 2, m: 4, e: 5 } } };

const run = async (theme: R): Promise<R> => (await build(theme as never, { adapters: [], prefix: "x" } as never)) as unknown as R;
/** The declarations of a utility class (`x-p-md`) or a component (`card`), as `property=value` (a token reference by its path). */
const said = (r: R, name: string): string[] =>
  (r["model"]?.rules ?? [])
    .filter((x: R) => x["owner"].name === name || x["owner"].path === `components.${name}`)
    .flatMap((x: R) => x["declarations"].map((d: R) => `${d["property"]}=${JSON.stringify(d["value"])}`));
const properties = (lines: string[]): string[] => lines.map((l) => l.slice(0, l.indexOf("=")));
const applied = async (apply: string, more: R = {}): Promise<string[]> => {
  const r = await run({ ...base, ...more, components: { card: { apply } } });
  expect(r["messages"].filter((m: R) => m["level"] !== "note"), apply).toEqual([]);
  return said(r, "card");
};

describe("apply reads what it read", () => {
  it.each([
    ["border-t-[var(--w)]", ["borderTopWidth", "borderTopStyle"], "--w"],
    ["border-t-strong", ["borderTopWidth", "borderTopStyle"], "borders.width.strong"],
    ["decoration-[var(--t)]", ["textDecorationColor"], "--t"],
    ["decoration-2", ["textDecorationColor"], "colors.2"],
  ])("%s", async (word, props, value) => {
    const lines = await applied(word);
    expect(properties(lines)).toEqual(props);
    expect(lines[0]).toContain(value);
  });
  it("a kind hint, a literal and a full path reach the new meaning", async () => {
    expect(properties(await applied("border-t-[color:var(--w)]"))).toEqual(["borderTopColor"]);
    expect(properties(await applied("border-t-[#ff0000]"))).toEqual(["borderTopColor"]);
    expect(properties(await applied("border-t-ink"))).toEqual(["borderTopColor"]);
    expect(properties(await applied("decoration-[2px]"))).toEqual(["textDecorationThickness"]);
    expect(properties(await applied("decoration-[length:var(--t)]"))).toEqual(["textDecorationThickness"]);
    // no token named 2: the number
    expect(properties(await applied("decoration-3"))).toEqual(["textDecorationThickness"]);
  });
  it("a token s or e beside a base token keeps rounded-s and border-e", async () => {
    for (const [word, props, token] of [
      ["rounded-s", ["borderRadius"], "borders.radius.s"],
      ["rounded-e", ["borderRadius"], "borders.radius.e"],
      ["border-s", ["borderWidth", "borderStyle"], "borders.width.s"],
      ["border-e", ["borderWidth", "borderStyle"], "borders.width.e"],
    ] as const) {
      const r = await run({ ...roots, components: { card: { apply: word } } });
      expect(r["messages"].filter((m: R) => m["level"] === "error"), word).toEqual([]);
      expect(properties(said(r, "card")), word).toEqual(props);
      expect(said(r, "card")[0], word).toContain(token);
    }
  });
  it("a side inside a wider side wins, in either order, as pl over px", async () => {
    for (const words of ["rounded-s-md rounded-ss-lg", "rounded-ss-lg rounded-s-md"]) {
      const lines = await applied(words, { borders: { radius: { md: 6, lg: 12 } } });
      expect(properties(lines).sort(), words).toEqual(["borderEndStartRadius", "borderStartStartRadius"]);
      expect(lines.find((l) => l.startsWith("borderStartStartRadius"))).toContain("radius.lg");
    }
    // a physical corner beside a logical side: both are written, the narrower last
    for (const words of ["rounded-s-md rounded-tl-lg", "rounded-tl-lg rounded-s-md"])
      expect(properties(await applied(words, { borders: { radius: { md: 6, lg: 12 } } })).slice(-1)[0], words).toBe("borderTopLeftRadius");
  });
});

/** The one warning for each class that isn't made. */
const notMade = (r: R): string[] => r["messages"].filter((m: R) => m["code"] === "name.class-not-made").map((m: R) => `${m["level"]} ${m["path"]}: ${m["problem"]} / ${m["fix"]}`);
const errors = (r: R): R[] => r["messages"].filter((m: R) => m["level"] === "error");

describe("the classes a theme had are the classes it has", () => {
  it("radius and width tokens s and e beside a base token", async () => {
    const r = await run({ ...roots, utilities: { radii: true, borders: true } });
    expect(errors(r)).toEqual([]);
    for (const [name, props, token] of [
      ["x-rounded-s", ["borderRadius"], "borders.radius.s"],
      ["x-rounded-e", ["borderRadius"], "borders.radius.e"],
      ["x-border-s", ["borderWidth", "borderStyle"], "borders.width.s"],
      ["x-border-e", ["borderWidth", "borderStyle"], "borders.width.e"],
    ] as const) {
      expect(properties(said(r, name)), name).toEqual(props);
      expect(said(r, name)[0], name).toContain(token);
    }
    const warnings = notMade(r);
    expect(warnings).toHaveLength(4);
    expect(warnings.join("\n")).toContain("borders.radius.s keeps the class \"x-rounded-s\", so none is made for borders.radius (border-start-start-radius and border-end-start-radius)");
    expect(warnings.every((w) => w.startsWith("warning utilities."))).toBe(true);
  });
  it("a colour auto or from-font keeps decoration-auto and decoration-from-font", async () => {
    const r = await run({ ...base, utilities: { typography: true, colors: true } });
    expect(errors(r)).toEqual([]);
    expect(properties(said(r, "x-decoration-auto"))).toEqual(["textDecorationColor"]);
    expect(properties(said(r, "x-decoration-from-font"))).toEqual(["textDecorationColor"]);
    expect(notMade(r)).toHaveLength(2);
    expect(notMade(r).join("\n")).toContain("so none is made for the keyword auto (text-decoration-thickness)");
  });
  it("a component named like a new class keeps its class", async () => {
    const components = Object.fromEntries(["order-first", "basis-md", "indent-md", "border-s-thin"].map((n) => [n, { apply: "w-md" }]));
    const r = await run({ ...base, components, utilities: { layout: true, typography: true, borders: true } });
    expect(errors(r)).toEqual([]);
    for (const n of Object.keys(components)) expect(properties(said(r, n)), n).toEqual(["width"]);
    expect((r["model"].rules as R[]).filter((x) => x["owner"].kind === "utility" && /^x-(order-first|basis-md|indent-md|border-s-thin)$/.test(x["owner"].name))).toEqual([]);
    expect(notMade(r)).toHaveLength(4);
  });
  it("two names 0.2.2 had are still an error", async () => {
    const r = await run({ ...base, colors: { t: "#000000" }, borders: { width: { t: 1, base: 2 } }, utilities: { borders: true } });
    expect(errors(r).map((m) => m["code"])).toContain("name.clash");
  });
});
