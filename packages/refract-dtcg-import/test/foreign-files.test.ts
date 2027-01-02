// What two public token files showed about the tokens-only import (step 236): names that print the same, `var()` and quoted names in font lists, fields a
// composite does not have, a group's `$description` and `$deprecated`, the reason of each unplaced token, and an object of modes as a value.
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { dtcg } from "@refractkit/dtcg";
import { fromDTCG } from "../src/index.ts";
import { NAMESPACES } from "../src/names.ts";
import { ROWS } from "../src/place.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const PROFILE = "com.refractkit.profile";
const px = (value: number): R => ({ value, unit: "px" });
const hex = (h: string): R => ({ colorSpace: "srgb", components: [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), alpha: 1, hex: h });
const colour = (h: string): R => ({ $type: "color", $value: hex(h) });
const families = (v: unknown): R => ({ font: { family: { body: { $type: "fontFamily", $value: v } } } });

/** Imports one token file and builds the result: no error either way. */
const imp = async (doc: R) => {
  const r = await fromDTCG({ files: { "tokens.json": doc } });
  const raw = r.raw as R;
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const built = await build(raw as never, { prefix: "df", adapters: [] } as never);
  expect(built.messages.filter((m) => m.level === "error")).toEqual([]);
  const of = (code: string): string => r.messages.filter((m) => m.code === code).map((m) => `${m.problem} | ${m.fix}`).join("\n");
  return { raw, messages: r.messages, of, unplaced: (raw.$extensions?.[PROFILE]?.unplaced ?? {}) as R };
};

describe("two names that print the same", () => {
  it("gives the later one a trailing `_`, and aliases follow it", async () => {
    const r = await imp({ color: { $type: "color", brand: { charcoal: { $value: hex("#111111") } }, "brand-charcoal": { $value: hex("#222222") }, use: { $value: "{color.brand-charcoal}" } } });
    expect(r.raw.colors.brand.charcoal.base).toBe("#111111");
    expect(r.raw.colors["brand-charcoal_"].base).toBe("#222222");
    expect(r.raw.colors.use.base).toEqual({ ref: "colors.brand-charcoal_" });
    expect(r.of("import.renamed")).toContain("color.brand-charcoal → colors.brand-charcoal_");
  });
  it("takes another `_` while the name is taken", async () => {
    const r = await imp({ color: { $type: "color", "brand-a": colour("#111111"), brand_a: colour("#222222"), brand: { a: colour("#333333") } } });
    expect(Object.keys(r.raw.colors)).toEqual(["brand-a", "brand_a_", "brand"]);
    expect(Object.keys(r.raw.colors.brand)).toContain("a__");
  });
  it("moves a renamed colour's children with it, whichever is written first", async () => {
    for (const group of [{ $root: colour("#222222"), dark: colour("#333333") }, { dark: colour("#333333"), $root: colour("#222222") }]) {
      const r = await imp({ color: { brand: { charcoal: colour("#111111") }, "brand-charcoal": group } });
      expect(r.raw.colors["brand-charcoal_"]).toMatchObject({ base: "#222222", dark: expect.anything() });
      expect(r.raw.colors["brand-charcoal"]).toBeUndefined();
    }
  });
  it("covers mixins, two slots with one namespace, and a mode's toggle", async () => {
    const type = { $type: "typography", $value: { fontFamily: "Inter", fontSize: px(16), fontWeight: 400, lineHeight: 1.5, letterSpacing: px(0) } };
    const r = await imp({
      typography: { heading: { big: type }, "heading-big": type },
      font: { family: { "weight-bold": { $type: "fontFamily", $value: "Inter" } }, weight: { bold: { $type: "fontWeight", $value: 700 } } },
    });
    expect(r.raw.typography.mixins["heading-big_"]).toBeDefined();
    expect(r.raw.typography.fontWeight.bold_).toBeDefined();
    const toggles = await fromDTCG({
      resolver: { version: "2025.10", sets: { base: { sources: [{ $ref: "b.json" }] } }, modifiers: { color: { default: "a", contexts: { a: [], brand: [{ $ref: "d.json" }] } } }, resolutionOrder: [{ $ref: "#/sets/base" }, { $ref: "#/modifiers/color" }] },
      files: { "b.json": { color: { brand: colour("#111111") } }, "d.json": { color: { brand: colour("#222222") } } },
    });
    expect((toggles.raw as R).colors.brand_).toBeDefined();
    expect((await build(toggles.raw as never, { prefix: "df", adapters: [] } as never)).messages.filter((m) => m.level === "error")).toEqual([]);
  });
  it("names each slot's namespace as core does", () => {
    const dir = fileURLToPath(new URL("../../refract/src/subsystems/", import.meta.url));
    const found = new Set<string>();
    for (const domain of readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()))
      for (const m of readFileSync(`${dir}${domain.name}/index.ts`, "utf8").matchAll(/^\s+(?:"?([A-Za-z*]+)"?): token\([^\n]*?namespace: "([a-z-]+)"|^\s+"\*": token\([^)]*?namespace: "([a-z-]+)"/gms))
        found.add(`${m[1] === undefined || m[1] === "*" ? domain.name : `${domain.name}.${m[1]}`}=${m[2] ?? m[3]}`);
    expect(Object.keys(NAMESPACES).sort()).toEqual(ROWS.map((r) => r.path).sort());
    for (const [slot, ns] of Object.entries(NAMESPACES)) expect([...found]).toContain(`${slot}=${ns}`);
  });
});

describe("font lists", () => {
  const value = (raw: R): unknown => raw.typography.fontFamily.body;
  const base = (v: unknown): unknown => (v as R).base ?? v;
  it("reads a `var()` with a fallback as the fallback, and says so", async () => {
    const r = await imp(families("var(--default-regular-font, 'GitLab Sans'), sans-serif"));
    expect(base(value(r.raw))).toBe("'GitLab Sans', sans-serif");
    expect(r.of("import.font-var")).toContain("font.family.body (`var(--default-regular-font, 'GitLab Sans')` read as GitLab Sans)");
  });
  it("leaves out a `var()` without one", async () => {
    const r = await imp(families(["var(--x)", "Inter"]));
    expect(base(value(r.raw))).toBe("Inter");
    expect(r.of("import.font-var")).toContain("`var(--x)` left out");
  });
  it("keeps a token with no family left under `unplaced`", async () => {
    const r = await imp(families(["var(--x)", "var(--y, var(--z))"]));
    expect(r.raw.typography).toBeUndefined();
    expect(r.unplaced["font.family.body"].why).toBe("fontFamily: its font list has no family beside `var()`");
    expect(r.of("import.font-var")).toContain("font.family.body");
  });
  it("keeps another literal `var()` under `unplaced`, with a warning", async () => {
    const r = await imp({ font: { weight: { body: { $type: "fontWeight", $value: "var(--w)" } } } });
    expect(r.unplaced["font.weight.body"].why).toMatch(/^fontWeight: /);
    expect(r.of("import.value-unread")).toContain("font.weight.body");
  });
  it("takes the outer quotes off a name, in a list, alone and in a typography", async () => {
    const t = { $type: "typography", $value: { fontFamily: ["\"Acme Sans\""], fontSize: px(16), fontWeight: 400, lineHeight: 1.5, letterSpacing: px(0) } };
    for (const v of [["'Acme Sans'", "sans-serif"], "'Acme Sans'", "\"Acme Sans\""]) {
      const r = await imp({ ...families(v), text: { title: t } });
      expect(base(value(r.raw))).toBe(Array.isArray(v) ? "'Acme Sans', sans-serif" : "'Acme Sans'");
      expect(r.raw.typography.mixins.title.css.fontFamily).toBe("'Acme Sans'");
      expect(r.messages.map((m) => m.code)).toEqual(["import.summary"]);
    }
  });
});

describe("fields a composite does not have", () => {
  it("are listed with their token, and kept with it", async () => {
    const r = await imp({ text: { title: { $type: "typography", $value: { fontFamily: ["Inter"], fontSize: px(20), fontWeight: 700, lineHeight: 1.2, letterSpacing: px(0), marginTop: px(8), color: "#111111" } } } });
    expect(r.raw.typography.mixins.title.$extensions[PROFILE].fields).toEqual({ marginTop: px(8), color: "#111111" });
    expect(r.of("import.field-unknown")).toMatch(/typography\.mixins\.title|text\.title \(typography: marginTop\).*text\.title \(typography: color\)/s);
  });
  it("of a shadow layer too", async () => {
    const r = await imp({ shadow: { sm: { $type: "shadow", $value: [{ offsetX: px(0), offsetY: px(1), blur: px(2), spread: px(0), color: hex("#000000"), glow: true }] } } });
    expect(r.raw.effects.shadow.sm.$extensions[PROFILE].fields).toEqual({ "0.glow": true });
    expect(r.of("import.field-unknown")).toContain("shadow.sm (shadow: 0.glow)");
  });
});

describe("a group's own properties", () => {
  it("becomes the group's description, and deprecates each token under it", async () => {
    const r = await imp({ color: { $type: "color", old: { $deprecated: true, $description: "Old colours.", red: { $value: hex("#ff0000") }, blue: { $deprecated: false, $value: hex("#0000ff") } } } });
    expect(r.raw.colors.old.$description).toBe("Old colours.");
    expect(r.raw.colors.old.red.$extensions[PROFILE].deprecated).toBe(true);
    expect(r.raw.colors.old.blue.$extensions[PROFILE].deprecated).toBe(false);
  });
  it("is the slot's when the group is the slot", async () => {
    const r = await imp({ spacing: { $description: "Steps.", sm: { $type: "dimension", $value: px(4) } } });
    expect(r.raw.layout.spacing.$description).toBe("Steps.");
  });
  it("is kept and said where the raw theme has no place for it", async () => {
    const r = await imp({ spacing: { old: { $description: "Old.", $deprecated: "use spacing", sm: { $type: "dimension", $value: px(4) }, x: { $value: "?" } } }, color: { $type: "color", new: { red: colour("#ff0000") } } });
    expect(r.of("import.group-unplaced")).toContain("spacing.old ($description)");
    expect(r.raw.$extensions[PROFILE].groups).toEqual({ "spacing.old": { $description: "Old." } });
    expect(r.raw.layout.spacing["old-sm"].$extensions[PROFILE].deprecated).toBe("use spacing");
    expect(r.unplaced["spacing.old.x"].token.$deprecated).toBe("use spacing");
  });
});

describe("the reason of every unplaced token", () => {
  const many: R = { misc: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`t${i}`, { $type: "dimension", $value: px(i) }])) };
  it("is its `why`, and the message says where the list is", async () => {
    const r = await imp({ ...many, color: { bad: { $type: "color", $value: "nope" } } });
    expect(Object.values(r.unplaced).map((u) => (u as R).why)).toEqual([...Array(10).fill("no hint matched"), "color: invalid color"]);
    expect(r.of("import.unplaced")).toContain("and 2 more");
    for (const code of ["import.unplaced", "import.value-unread"]) expect(r.of(code)).toContain(`$extensions["${PROFILE}"].unplaced`);
  });
  it("survives a round trip through the DTCG profile", async () => {
    const r = await imp({ ...many, spacing: { sm: { $type: "dimension", $value: px(4) } } });
    const built = await build(r.raw as never, { prefix: "df", adapters: [{ use: "dtcg", profile: true }] } as never, { adapters: { dtcg } } as never);
    const files = Object.fromEntries(Object.entries(built.outputs["dtcg"] as Record<string, string>).map(([k, v]) => [k.replace(/^dtcg\//, ""), v]));
    const back = (await fromDTCG({ resolver: files["theme.resolver.json"] ?? files["resolver.json"], files })).raw as R;
    expect(back.$extensions[PROFILE].unplaced).toEqual(r.unplaced);
  });
});

describe("a value that is an object of modes", () => {
  it("is not read, and the reason says why", async () => {
    const r = await imp({ color: { $type: "color", bg: { $value: { default: "#ffffff", dark: "#000000" } } } });
    expect(r.unplaced["color.bg"].why).toBe("color: its value is an object of modes (default, dark), which DTCG does not have; write one file per mode and a resolver");
    expect(r.of("import.value-unread")).toContain("an object of modes (default, dark)");
  });
});

describe("a family name with an apostrophe", () => {
  it("is quoted so CSS reads it, and comes back from an export as it was", async () => {
    const r = await imp(families(["Bob's Font", "sans-serif"]));
    expect(JSON.stringify(r.raw.typography.fontFamily.body)).toContain(JSON.stringify(`"Bob's Font", sans-serif`));
    const out = await build(r.raw as never, { prefix: "df", adapters: [dtcg] } as never);
    const text = Object.values(out.outputs["dtcg"] as Record<string, string>).join("\n").replace(/\s+/g, "");
    expect(text).toContain(`["Bob'sFont","sans-serif"]`);
  });
});

describe("a group that takes its tokens from another (`$extends`)", () => {
  it("is not read, and the message says what is missing", async () => {
    const r = await imp({ color: { $type: "color", a: { x: colour("#111111") }, b: { $extends: "{color.a}", y: colour("#222222") } } });
    expect(r.of("import.group-unplaced")).toContain("the tokens it inherits are missing from the raw theme: color.b ($extends: \"{color.a}\")");
    expect(r.raw.$extensions[PROFILE].groups["color.b"]).toEqual({ $extends: "{color.a}" });
  });
});
