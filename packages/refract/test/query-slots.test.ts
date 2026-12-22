// M1.T7.S4a: path hints on the token slots and the published table `@theme-registry/refract/slots.json` (ADR 0008, Q1141, Q1146 to Q1149).
import { describe, expect, it } from "vitest";
import { defineSubsystem, token } from "../src/core/index";
import { checkRegistry } from "../src/core/registry";
import { slotData } from "../src/core/subsystem";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { slotRows } from "../src/core/slot-rows";
import type { SlotRow } from "../src/query";

// The published table (`@theme-registry/refract/slots.json`): the built-in token slots with their path hints (Q1146).
// Regenerate with `UPDATE_SLOTS=1 pnpm --filter @theme-registry/refract test query-slots`.
const FILE = fileURLToPath(new URL("../schema/slots.v1.json", import.meta.url));
const generated = (): string => `${JSON.stringify({ version: 1, slots: slotRows(SUBSYSTEMS) }, null, 2)}\n`;
if (process.env["UPDATE_SLOTS"]) {
  if (process.env["CI"]) throw new Error("UPDATE_SLOTS rewrites schema/slots.v1.json: run it locally and commit the file, never in CI");
  writeFileSync(FILE, generated());
}
const slots = (): readonly SlotRow[] => (JSON.parse(readFileSync(FILE, "utf8")) as { slots: SlotRow[] }).slots;
import { emitJsonSchema } from "../src/core/schema/index";
import { RawThemeJson } from "../src/subsystems/index";
import { SUBSYSTEMS } from "../src/subsystems/index";

describe("schema/slots.v1.json", () => {
  it("is what the subsystems declare now (a changed hint fails until the file is regenerated)", () => {
    expect(existsSync(FILE)).toBe(true);
    expect(readFileSync(FILE, "utf8")).toBe(generated());
    expect(JSON.parse(readFileSync(FILE, "utf8")).version).toBe(1);
  });
});

describe("the slot table", () => {
  it("lists borders.radius with its hints, and one row per built-in token slot, in schema order", () => {
    const rows = slots();
    expect(rows.find((r) => r.path === "borders.radius")).toEqual({ path: "borders.radius", kind: "length", hints: ["radius", "radii", "rounded", "corner", "corners", "border-radius", "border-radii", "border.radius", "border.radii"], weak: [] });
    expect(rows.find((r) => r.path === "colors")).toMatchObject({ kind: "colour", hints: expect.arrayContaining(["color", "palette"]) });
    const expected = SUBSYSTEMS.flatMap((sub) => Object.entries(sub.schema).filter(([, sp]) => sp.tag === "token").map(([k, sp]) => ({ path: k === "*" ? sub.key : `${sub.key}.${k}`, kind: (sp as { kind: string }).kind })));
    expect(rows.map((r) => ({ path: r.path, kind: r.kind }))).toEqual(expected);
  });

  it("agrees with the composed schema: hints, unit, and every path is a slot the schema accepts", () => {
    const data = slotData(SUBSYSTEMS);
    type Node = { $ref?: string; properties?: Record<string, Node> };
    const schema = emitJsonSchema(RawThemeJson) as unknown as { $defs: Record<string, Node> };
    const def = (n: Node | undefined): Node | undefined => (n?.$ref ? schema.$defs[n.$ref.replace("#/$defs/", "")] : n);
    const root = def({ $ref: "#/$defs/RawTheme" })!;
    for (const sub of SUBSYSTEMS)
      for (const [k, sp] of Object.entries(sub.schema)) {
        if (sp.tag !== "token") continue;
        const path = k === "*" ? sub.key : `${sub.key}.${k}`;
        const row = slots().find((r) => r.path === path)!;
        expect(row, path).toBeDefined();
        expect(row.hints, path).toEqual(sp.hints ?? []);
        expect(row.weak, path).toEqual(sp.weakHints ?? []);
        expect(row.unit, path).toEqual(data[path]?.unit);
        const dom = def(root.properties?.[sub.key]);
        expect(dom, sub.key).toBeDefined();
        if (k !== "*") expect(Object.keys(dom!.properties ?? {}), path).toContain(k);
      }
  });
});

describe("the start-up check", () => {
  type Spec = [slot: string, hints: readonly string[], weak?: readonly string[]];
  const sub = (key: string, ...slotsOf: Spec[]) => defineSubsystem({ key, schema: Object.fromEntries(slotsOf.map(([k, hints, weakHints]) => [k, token("length", { hints, ...(weakHints && { weakHints }) })])) } as never);
  it("the built-in subsystems pass", () => {
    expect(() => checkRegistry(SUBSYSTEMS)).not.toThrow();
  });
  it("throws on a hint that is not kebab-case whole segments, naming the slot and the hint", () => {
    expect(() => sub("toy", ["a", ["Radius"]])).toThrow(/toy\.a: the path hint "Radius"/);
    expect(() => sub("toy", ["a", ["fontSize"]])).toThrow(/toy\.a/);
    expect(() => sub("toy", ["a", ["border width"]])).toThrow(/toy\.a/);
    expect(() => sub("toy", ["a", ["a..b"]])).toThrow(/toy\.a/);
    expect(() => sub("toy", ["a", [""]])).toThrow(/toy\.a/);
    expect(() => sub("toy", ["a", [], ["Size"]])).toThrow(/toy\.a: the path hint "Size"/);
  });
  it("accepts kebab-case segments joined by dots", () => {
    expect(() => sub("toy", ["a", ["font-size", "border.width", "z-index"]])).not.toThrow();
  });
  it("throws on a hint listed twice, or on two slots of one subsystem", () => {
    expect(() => sub("toy", ["a", ["gap", "gap"]])).toThrow(/toy\.a: the path hint "gap" is listed twice/);
    expect(() => sub("toy", ["a", ["gap"]], ["b", ["gap"]])).toThrow(/toy\.b: the path hint "gap" is also on toy\.a/);
  });
  it("throws on the same hint on slots of two subsystems, whatever their kinds", () => {
    expect(() => checkRegistry([sub("one", ["a", ["gap"]]), sub("two", ["a", ["gap"]])])).toThrow(/two\.a: the path hint "gap" is also on one\.a/);
    const other = defineSubsystem({ key: "two", schema: { a: token("opacity", { hints: ["gap"] }) } } as never);
    expect(() => checkRegistry([sub("one", ["a", ["gap"]]), other])).toThrow(/two\.a: the path hint "gap" is also on one\.a/);
  });
  it("throws when a strong hint and a weak hint are the same, in one slot or two", () => {
    expect(() => sub("toy", ["a", ["size"], ["size"]])).toThrow(/toy\.a: the path hint "size" is listed twice/);
    expect(() => checkRegistry([sub("one", ["a", ["size"]]), sub("two", ["a", [], ["size"]])])).toThrow(/two\.a: the path hint "size" is also on one\.a/);
    expect(() => checkRegistry([sub("one", ["a", [], ["size"]]), sub("two", ["a", ["size"]])])).toThrow(/two\.a: the path hint "size" is also on one\.a/);
  });
});

/** The placement rule of ADR 0008 as an importer applies it (210b); a helper of this test. Segments are kebab-cased, the longest strong match wins, weak hints only when no strong hint of a candidate slot matches; a tie places nowhere. `kinds` narrows the candidate slots. */
const kebab = (x: string): string => x.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).toLowerCase();
const place = (path: string, kinds?: readonly string[]): string | undefined => {
  const segs = path.split(".").map(kebab);
  const rows = slots().filter((r) => !kinds || kinds.includes(r.kind));
  const best = (pick: (r: SlotRow) => readonly string[]): string | undefined => {
    let top: { len: number; slot: string } | undefined;
    let tie = false;
    for (const row of rows)
      for (const h of pick(row)) {
        const hs = h.split(".");
        for (let i = 0; i + hs.length <= segs.length; i++) {
          if (!hs.every((s, j) => s === segs[i + j])) continue;
          if (!top || hs.length > top.len) { top = { len: hs.length, slot: row.path }; tie = false; }
          else if (hs.length === top.len && top.slot !== row.path) tie = true;
        }
      }
    return top === undefined ? undefined : tie ? "tie" : top.slot;
  };
  const strong = best((r) => r.hints);
  const hit = strong ?? best((r) => r.weak);
  return hit === "tie" ? undefined : hit;
};
const LENGTH = ["length"];
describe("longest whole-segment match", () => {
  const table: [string, string][] = [
    ["border.width.thin", "borders.width"],
    ["letter-spacing.tight", "typography.letterSpacing"],
    ["space.md", "layout.spacing"],
    ["font.size.lg", "typography.fontSize"],
    ["radius.sm", "borders.radius"],
    ["border.radius.lg", "borders.radius"],
    ["spacing.4", "layout.spacing"],
    ["font.weight.bold", "typography.fontWeight"],
    ["font.family.sans", "typography.fontFamily"],
    ["font.line-height.tight", "typography.lineHeight"],
    ["color.brand.500", "colors"],
    ["shadow.md", "effects.shadow"],
    ["z-index.modal", "effects.zIndex"],
    ["opacity.50", "effects.opacity"],
    ["motion.duration.fast", "animation.duration"],
    ["motion.easing.out", "animation.easing"],
    ["outline.offset.sm", "borders.offset"],
    ["gutter.lg", "layout.gutters"],
    ["size.lg", "layout.sizes"],
    ["blur.md", "effects.blur"],
    // the amended rule (Q1147, Q1149): kebab-cased segments, strong before weak
    ["size.font.small", "typography.fontSize"],
    ["size.padding.medium", "layout.spacing"],
    ["size.radius.lg", "borders.radius"],
    ["grid.gutter.width", "layout.gutters"],
    ["icon.stroke.width", "borders.width"],
    ["ring.width.2", "borders.width"],
    ["md.sys.shape.corner.small", "borders.radius"],
    ["fontSizes.lg", "typography.fontSize"],
    ["borderRadius.lg", "borders.radius"],
    ["lineHeights.tight", "typography.lineHeight"],
    ["sizes.icon.sm", "layout.sizes"],
    ["z.modal", "effects.zIndex"],
  ];
  it.each(table)("%s → %s", (path, slot) => expect(place(path)).toBe(slot));
  it("stroke.weight.thin (a length) → borders.width, not the weak font weight", () => expect(place("stroke.weight.thin", LENGTH)).toBe("borders.width"));
  it("a weak hint matches only when no strong hint does: weight.bold is the font weight", () => expect(place("weight.bold")).toBe("typography.fontWeight"));
  it("letter-spacing is one segment and never matches spacing", () => expect(place("letter-spacing.tight")).not.toBe("layout.spacing"));
  it("a true tie places nowhere", () => expect(place("radius.shadow")).toBeUndefined());
  it("a token that matches nothing places nowhere", () => expect(place("foo.bar")).toBeUndefined());
});

describe("consumers load the published table", () => {
  const cwd = fileURLToPath(new URL("..", import.meta.url));
  const run = (args: string[]): string => execFileSync(process.execPath, args, { cwd, encoding: "utf8" }).trim();
  const probe = 'const t = X; console.log(JSON.stringify([t.version, t.slots.length, t.slots.find((s) => s.path === "borders.radius").hints[0]]))';
  const expected = JSON.stringify([1, slots().length, "radius"]);
  it("require(\"@theme-registry/refract/slots.json\")", () => {
    expect(run(["-e", probe.replace("X", 'require("@theme-registry/refract/slots.json")')])).toBe(expected);
    expect(run(["-e", probe.replace("X", 'require("@theme-registry/refract/slots.v1.json")')])).toBe(expected);
  });
  it("import(…, { with: { type: \"json\" } })", () => {
    const code = `const { default: t } = await import("@theme-registry/refract/slots.json", { with: { type: "json" } }); ${probe.replace("const t = X; ", "")}`;
    expect(run(["--input-type=module", "-e", code])).toBe(expected);
  });
});
