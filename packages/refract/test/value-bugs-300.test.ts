// Step 300 (S68): value bugs the audit docs found. Each test failed before its fix.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { add, multiply, ref, round, tokens } from "../src/index";

const NONE = { adapters: [] } as unknown as RefractConfig;
const errors = (r: { messages: { level: string; path: string; problem: string; fix?: string | undefined }[] }) => r.messages.filter((m) => m.level === "error");
const run = (theme: Record<string, unknown>) => build({ format: 2, ...theme } as never, NONE);

describe("a radius or an outline offset takes no width keyword", () => {
  it("refuses thin, medium and thick on a radius and an offset, naming the key", async () => {
    for (const w of ["auto", "none", "normal", "stretch", "thin", "medium", "thick", "fit-content", "min-content", "max-content"]) {
      const r = await run({ borders: { radius: { k: w }, offset: { k: w } } });
      expect(errors(r).map((m) => m.path).sort()).toEqual(["borders.offset.k", "borders.radius.k"]);
      expect(errors(r)[0]!.problem).toBe(`"${w}" is a keyword this value cannot be`);
      expect(errors(r)[0]!.fix).toContain("write a length");
    }
  });
  it("a border width keeps the keywords, and a radius and an offset take a length and the CSS-wide keywords", async () => {
    const r = await run({ borders: { width: { a: "thin", b: "thick" }, radius: { a: 4, b: "50%", c: "inherit" }, offset: { a: 2, b: "calc(1px + 1px)" } } });
    expect(errors(r)).toEqual([]);
  });
});

describe("{ literal } on a radius", () => {
  it("prints as written and never says [object Object]", async () => {
    const r = await run({ borders: { radius: { l: { literal: "50% / 10%" }, m: { literal: "50%" } } } });
    expect(errors(r)).toEqual([]);
    for (const m of r.messages) expect(`${m.problem} ${m.fix ?? ""}`).not.toContain("[object Object]");
  });
  it("a literal that is no length is still refused, and the message shows the literal, never [object Object] or the model's JSON", async () => {
    const r = await run({ borders: { radius: { k: { literal: "red" } } } });
    expect(errors(r).map((m) => m.problem)).toEqual(['{ literal: "red" } is not a length']);
    for (const m of r.messages) expect(`${m.problem} ${m.fix ?? ""}`).not.toContain("[object Object]");
  });
});

describe("a written literal that holds several lengths", () => {
  it("passes on a radius only: one to four lengths, then optionally a slash and one to four more", async () => {
    for (const l of ["10px 20px", "10px 20px / 5px", "50% / 10%", "1px 2px 3px 4px / 1px 2px 3px 4px"]) expect(errors(await run({ borders: { radius: { k: { literal: l } } } })), l).toEqual([]);
  });
  it("is refused on a radius when a word is no length, a keyword the slot refuses, or there are too many", async () => {
    for (const l of ["auto / thin", "10px thin", "1px 2px 3px 4px 5px", "1px / 2px / 3px", "10px /", "red"]) expect(errors(await run({ borders: { radius: { k: { literal: l } } } })).length, l).toBe(1);
  });
  it("is refused as before on every other length slot", async () => {
    for (const t of [{ typography: { fontSize: { base: 16, k: { literal: "1px / 2px" } } } }, { layout: { spacing: { k: { literal: "1px 2px" } } } }, { layout: { sizes: { k: { literal: "10px 20px" } } } }, { borders: { width: { k: { literal: "1px / 2px" } } } }, { borders: { offset: { k: { literal: "10px 20px" } } } }])
      expect(errors(await run(t)).length, JSON.stringify(t)).toBe(1);
  });
  it("a literal that is no length says what a literal is, with the way out", async () => {
    const r = errors(await run({ borders: { radius: { k: { literal: "red" } } }, layout: { spacing: { k: { literal: "red" } } } }));
    expect(r[0]!.problem).toBe('{ literal: "red" } is not a length');
    expect(r[1]!.fix).toBe('a literal on a length is one length or a CSS function, written as CSS; for a value set elsewhere write { var: "--x" }');
    expect(r[0]!.fix).toContain("50% / 10%");
  });
  it("the pattern message on a radius does not offer the keywords it refuses", async () => {
    const r = errors(await run({ borders: { radius: { k: "banana" } } }));
    expect(r[0]!.problem).not.toMatch(/auto|none|normal|stretch/);
  });
});

describe("add on a time", () => {
  it("takes a time string and refuses a bare number, saying to write ms", async () => {
    expect(errors(await run({ animation: { duration: { base: 200, a: add("animation.duration", "50ms"), b: add("animation.duration", "0.1s") }, delay: { base: 100, z: add("animation.delay", "50ms") } } }))).toEqual([]);
    const bad = errors(await run({ animation: { duration: { base: 200, n: add("animation.duration", 50) }, delay: { base: 0, n: add("animation.delay", 50) } } }));
    expect(bad.map((m) => m.path)).toEqual(["animation.duration.n.modifiers[0].add", "animation.delay.n.modifiers[0].add"]);
    expect(bad[0]!.fix).toContain('"50ms"');
  });
  it("a time string is refused on a length and on a number", async () => {
    expect(errors(await run({ layout: { spacing: { base: 4, a: add("layout.spacing", "50ms") } } })).length).toBe(1);
    expect(errors(await run({ effects: { opacity: { base: 0.5, a: add("effects.opacity", "50ms") } } })).length).toBe(1);
  });
  it("holds along a chain: a time string after multiply, add or round; a bare number or a number token is refused there", async () => {
    const d = { animation: { duration: { base: 200 } } };
    const ok = (x: unknown) => run({ animation: { duration: { base: 200, x } }, effects: { opacity: { base: 0.5 } } });
    expect(errors(await ok(add(multiply("animation.duration", 2), "50ms")))).toEqual([]);
    expect(errors(await ok(add(add("animation.duration", "50ms"), "1s")))).toEqual([]);
    expect(errors(await ok(add(round("animation.duration", 50), "1s")))).toEqual([]);
    for (const bad of [add(multiply("animation.duration", 2), 100), add("animation.duration", ref("effects.opacity")), add(multiply("animation.duration", 2), ref("effects.opacity"))]) {
      const r = errors(await ok(bad));
      expect(r.length, JSON.stringify(bad)).toBe(1);
      expect(r[0]!.problem).toContain("takes a time");
    }
    expect(d).toBeDefined();
  });
});

describe("tokens`…` in the light cell of a colour pair", () => {
  it("builds in the light cell as in the dark cell", async () => {
    for (const edge of [[tokens`Canvas`, "#000"], ["#fff", tokens`Canvas`]]) {
      const r = await run({ colors: { edge } });
      expect(errors(r), JSON.stringify(errors(r))).toEqual([]);
    }
  });
});
