// Step 301 (S69), the CSS side: a harmony member's steps in the retheme data, and a join of a reference in a pair's light cell. Each test failed before its fix.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { ref, tokens } from "@refractkit/core";
import { css } from "../src/index.ts";
import { loadModule } from "./load-module.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const make = async (colors: R) => {
  const r = await build({ format: 2, colors } as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
  return { r, errors: r.messages.filter((m) => m.level === "error") };
};
const hue = (s: string): number => Number(/oklch\([\d.]+ [\d.]+ ([\d.]+)\)/.exec(s)?.[1]);
const decl = (text: string, name: string): string | undefined => new RegExp(`--df-color-${name}: ([^;]+);`).exec(text)?.[1];

describe("item 6: retheme of a harmony member's ladder", () => {
  it("prints the member's steps in the turned palette, not black and not the source's hue", async () => {
    const { r, errors } = await make({ brand: { base: "#0d9488", ladder: true, harmony: "complement" } });
    expect(errors).toEqual([]);
    const m = (await loadModule(r.outputs["css"] as Record<string, string>)) as R;
    const out = (m["retheme"]({ colors: { brand: "#e8590c" } }) as { css: string }).css;
    const source = hue(decl(out, "brand")!);
    for (const step of [50, 300, 500, 600, 950]) {
      const v = decl(out, `brand-complement-${step}`)!;
      expect(v, `step ${step}`).not.toBe("oklch(0 0 0)");
      const d = Math.abs(((hue(v) - source - 180 + 540) % 360) - 180);
      expect(d, `step ${step} hue`).toBeLessThan(0.5);
    }
    // the data: the member's steps read the member, with their own labels
    const data = m["data"] as R;
    expect(data["resolved"]["colors.brand-complement.600"]).toMatchObject({ fn: "ladder", source: "colors.brand-complement", label: 600 });
    const labels = (path: string): number[] => (Object.values(data["resolved"]) as R[]).filter((r) => r["fn"] === "ladder" && r["source"] === path).map((r) => r["label"] as number);
    expect(labels("colors.brand-complement")).toEqual(labels("colors.brand"));
    expect(labels("colors.brand")).toHaveLength(11);
  });
});

describe("item 6: retheme of a triadic palette with a [light, dark] pair equals a fresh build with the new seed", () => {
  const sheetOf = async (brand: R) => {
    const { r, errors } = await make({ brand: { ladder: brand, harmony: "triadic" } });
    expect(errors).toEqual([]);
    return r;
  };
  /** The colours each brand variable holds, by name: a retheme pair is one declaration, a fresh build prints one per mode. */
  const brandColours = (text: string): Map<string, Set<string>> => {
    const out = new Map<string, Set<string>>();
    for (const m of text.matchAll(/--df-color-(brand[\w-]*): ([^;]+);/g)) for (const c of m[2]!.matchAll(/oklch\([^)]+\)/g)) out.set(m[1]!, (out.get(m[1]!) ?? new Set()).add(c[0]));
    return out;
  };
  it("every brand declaration of the retheme output is one the fresh build prints", async () => {
    const before = await sheetOf(["#0d9488", "#5eead4"] as never);
    const fresh = await sheetOf(["#e8590c", "#fdba74"] as never);
    const m = (await loadModule(before.outputs["css"] as Record<string, string>)) as R;
    const out = (m["retheme"]({ colors: { brand: ["#e8590c", "#fdba74"] } }) as { css: string }).css;
    const want = brandColours(((fresh.outputs["css"] ?? {}) as Record<string, string>)["theme.css"] ?? "");
    const got = brandColours(out);
    expect(got.size).toBeGreaterThan(30);
    const off = [...got].flatMap(([n, vs]) => [...vs].filter((v) => !want.get(n)?.has(v)).map((v) => `${n}: ${v}`));
    expect(off).toEqual([]);
    expect(out).not.toContain("oklch(0 0 0)");
  });
});

describe("item 7: tokens`${ref(…)}` in the light cell of a pair", () => {
  it("builds, as it does in the dark cell: the cell prints the token's variable", async () => {
    const light = await make({ brand: "#0d9488", c: [tokens`${ref("colors.brand")}`, "#000"] });
    expect(light.errors).toEqual([]);
    const text = ((light.r.outputs["css"] ?? {}) as Record<string, string>)["theme.css"] ?? "";
    expect(decl(text, "c")).toBe("var(--df-color-brand)");
    expect(/prefers-color-scheme: dark[\s\S]*?--df-color-c: ([^;]+);/.exec(text)?.[1]).toBe("oklch(0 0 0)");
    const dark = await make({ brand: "#0d9488", c: ["#000", tokens`${ref("colors.brand")}`] });
    expect(dark.errors).toEqual([]);
    const darkText = ((dark.r.outputs["css"] ?? {}) as Record<string, string>)["theme.css"] ?? "";
    expect(/prefers-color-scheme: dark[\s\S]*?--df-color-c: ([^;]+);/.exec(darkText)?.[1]).toBe("var(--df-color-brand)");
    expect(decl(darkText, "c")).toBe("oklch(0 0 0)");
  });
});

describe("items 10 and 11: retheme with a [light, dark] pair on a theme with a brand", () => {
  const theme = (pair: string[]) => ({ brand: { ladder: pair }, });
  const make2 = async (pair: string[]) => {
    const r = await build({ format: 2, colors: theme(pair), brands: { ocean: { colors: { brand: ["#0369a1", "#7dd3fc"] } } } } as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    return r.outputs["css"] as Record<string, string>;
  };
  /** The brand variables of the rule that opens with `open`, as written. */
  const blockOf = (text: string, open: string): string[] => {
    const at = text.indexOf(open);
    expect(at, open).toBeGreaterThanOrEqual(0);
    return text.slice(at, text.indexOf("}", at)).split("\n").map((l) => l.trim()).filter((l) => /^--df-color-brand/.test(l));
  };
  it("10: does not throw, and prints the root's value at the new default seeds", async () => {
    const before = await make2(["#0d9488", "#5eead4"]);
    const m = (await loadModule(before)) as R;
    const out = (m["retheme"]({ colors: { brand: ["#e8590c", "#ffa94d"] } }) as { css: string }).css;
    const fresh = await make2(["#e8590c", "#ffa94d"]);
    expect(blockOf(out, ":root {")[0]).toBe(blockOf(fresh["theme.css"]!, '[data-df-brand="default"]')[0]);
    expect(blockOf(out, ":root {").length).toBe(12);
  });
  it("11: writes the default brand's block again, as the sheet writes it", async () => {
    const before = await make2(["#0d9488", "#5eead4"]);
    const m = (await loadModule(before)) as R;
    const out = (m["retheme"]({ colors: { brand: ["#e8590c", "#ffa94d"] } }) as { css: string }).css;
    const fresh = await make2(["#e8590c", "#ffa94d"]);
    // the rule is for every element with a brand; a brand with values of its own writes them after it
    expect(blockOf(out, ":root :where([data-df-brand]) {")).toEqual(blockOf(fresh["theme.css"]!, '[data-df-brand="default"]'));
  });
  it("11: a theme with no brands has no brand block", async () => {
    const r = await build({ format: 2, colors: { brand: { ladder: ["#0d9488", "#5eead4"] } } } as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
    const m = (await loadModule(r.outputs["css"] as Record<string, string>)) as R;
    expect((m["retheme"]({ colors: { brand: ["#e8590c", "#ffa94d"] } }) as { css: string }).css).not.toContain("data-df-brand");
  });
});
