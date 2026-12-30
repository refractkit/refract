// M2.5.T1.S1 (step 107): the catalogue as published data `@refractkit/core/catalogue.json` (ADR 0007 decision 4, ADR 0008 decision 3), every family's properties complete,
// the `filters` family (ADR 0002 decision 13), and the short names pinned against Tailwind 4.1's, written here by hand (not derived).
import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkShape } from "../src/core/schema/index";
import { catalogueData } from "../src/core/catalogue-data";
import type { CatalogueData } from "../src/query";
import catalogueJson from "../schema/catalogue.v1.json";
import { FAMILIES } from "../src/core/grammar/utilities";
import { RawTheme, SUBSYSTEMS } from "../src/subsystems/index";

// Regenerate with `UPDATE_CATALOGUE=1 pnpm --filter @refractkit/core test catalogue-data`.
const FILE = fileURLToPath(new URL("../schema/catalogue.v1.json", import.meta.url));
const generated = (): string => `${JSON.stringify(catalogueData(SUBSYSTEMS), null, 2)}\n`;
if (process.env["UPDATE_CATALOGUE"]) {
  if (process.env["CI"]) throw new Error("UPDATE_CATALOGUE rewrites schema/catalogue.v1.json: run it locally and commit the file, never in CI");
  writeFileSync(FILE, generated());
}
const data = (): CatalogueData => JSON.parse(readFileSync(FILE, "utf8")) as CatalogueData;
/** The optional keys of an entry, in the order the file writes them. */
const OPTIONAL = ["negative", "bare", "bareRange", "list", "implies", "since"];
const props = () => Object.entries(data().properties);
/** A property's families: its own and its shorts'. */
const familiesOf = (e: CatalogueData["properties"][string]): string[] => [...new Set([e.family, ...e.shorts.map((s) => s.family)].filter((f): f is string => f !== null))];

describe("schema/catalogue.v1.json", () => {
  it("is what the subsystems declare now (a changed row fails until the file is regenerated)", () => {
    expect(existsSync(FILE)).toBe(true);
    expect(readFileSync(FILE, "utf8")).toBe(generated());
  });
  it("is plain data: version 1, the grammar's families, properties sorted, each entry's keys in one order", () => {
    const d = data();
    expect(d.version).toBe(1);
    expect(d.families).toEqual([...FAMILIES]);
    expect(d.starter).toEqual(["spacing", "colors"]);
    expect(d.starter.every((f) => d.families.includes(f))).toBe(true);
    const names = Object.keys(d.properties);
    expect(names).toEqual([...names].sort());
    for (const [p, e] of props()) {
      const keys = Object.keys(e);
      expect(keys.slice(0, 5), p).toEqual(["shorts", "keywords", "domains", "family", "kind"]);
      expect(keys.slice(5), `${p}: the optional keys, in order`).toEqual(OPTIONAL.filter((k) => keys.includes(k)));
      for (const s of e.shorts) {
        const sk = Object.keys(s);
        expect(sk.slice(0, 5), `${p} ${s.short}`).toEqual(["short", "properties", "domains", "family", "keywords"]);
        expect(sk.slice(5), `${p} ${s.short}: root, wrap, since, if any`).toEqual(["root", "wrap", "since"].filter((k) => sk.includes(k)));
      }
      expect(keys, p).not.toContain("owner");
    }
  });
  it("says since which release a property has its names, for the ones that came after the first", () => {
    const later = props().flatMap(([p, e]) => (e.since === undefined ? [] : [[p, e.since]]));
    expect(new Set(later.map(([, v]) => v))).toEqual(new Set(["0.2.3"]));
    const names = later.map(([p]) => p!);
    expect(names).toHaveLength(55);
    for (const p of ["scrollMarginTop", "marginBlockStart", "insetBlockEnd", "flexBasis", "order", "maxInlineSize", "textIndent", "textDecorationThickness", "borderStartStartRadius", "borderInlineStartWidth", "borderTopColor"]) expect(names).toContain(p);
    for (const p of ["borderTopWidth", "textDecorationColor", "marginTop", "borderRadius", "borderColor"]) expect(names).not.toContain(p);
  });
  it("is typed by CatalogueData as imported: no cast", () => {
    const typed: CatalogueData = catalogueJson;
    expect(typed.version).toBe(1);
  });
  it("names a token kind as the model does (color, not colour)", () => {
    const kinds = new Set(props().map(([, e]) => e.kind));
    expect(kinds.has("color")).toBe(true);
    expect(kinds.has("colour")).toBe(false);
  });
  it("is shipped: the package exports it under both names, and /schema is in files", () => {
    const pkg = JSON.parse(readFileSync(fileURLToPath(new URL("../package.json", import.meta.url)), "utf8")) as { exports: Record<string, string>; files: string[] };
    expect(pkg.exports["./catalogue.json"]).toBe("./schema/catalogue.v1.json");
    expect(pkg.exports["./catalogue.v1.json"]).toBe("./schema/catalogue.v1.json");
    expect(pkg.files).toContain("/schema");
  });
  it("loads by its package name", () => {
    const cwd = fileURLToPath(new URL("..", import.meta.url));
    const out = execFileSync(process.execPath, ["-e", 'const c = require("@refractkit/core/catalogue.json"); console.log(c.version, c.properties.padding.shorts[0].short)'], { cwd, encoding: "utf8" }).trim();
    expect(out).toBe("1 p");
  });
});

describe("every family's properties are complete (M2.5.T1.S1 item 1)", () => {
  it("each family has properties, and each property's family is one of the grammar's", () => {
    const byFamily = new Map<string, string[]>();
    for (const [p, e] of props()) for (const f of familiesOf(e)) byFamily.set(f, [...(byFamily.get(f) ?? []), p]);
    expect([...byFamily.keys()].sort()).toEqual([...FAMILIES].sort());
    expect(FAMILIES).toHaveLength(14);
  });
  it("each property of a family has a short or keywords that are whole names, and a domain unless it is keywords only", () => {
    for (const [p, e] of props()) {
      if (familiesOf(e).length === 0) continue;
      const kws = Object.keys(e.keywords).length > 0;
      expect(e.shorts.length > 0 || kws, `${p}: no short and no keyword`).toBe(true);
      const domains = [...e.domains, ...e.shorts.flatMap((s) => s.domains)];
      expect(domains.length > 0 || kws, `${p}: no domain and no keyword`).toBe(true);
      for (const s of e.shorts) expect(s.domains.length > 0 || Object.keys(s.keywords).length > 0, `${p} ${s.short}: reads nothing`).toBe(true);
    }
  });
  it("the filters family: blur on filter, backdrop-blur on backdropFilter, both reading effects.blur", () => {
    const f = data().properties;
    expect(f["filter"]!.shorts.find((s) => s.short === "blur")).toEqual({ short: "blur", properties: ["filter"], domains: ["effects.blur"], family: "filters", keywords: {}, wrap: "blur" });
    expect(f["backdropFilter"]!.shorts).toEqual([{ short: "backdrop-blur", properties: ["backdropFilter"], domains: ["effects.blur"], family: "filters", keywords: {}, wrap: "blur" }]);
    // drop-shadow is a filter function in the shadows family (ADR 0008's table: shadow, text-shadow, drop-shadow read effects.shadow)
    expect(f["filter"]!.shorts.find((s) => s.short === "drop-shadow")).toMatchObject({ family: "shadows", domains: ["effects.shadow"], wrap: "drop-shadow" });
  });
  it("the grammar takes the filters family (it builds, and prints its classes, from M2.5.T1.S3)", () => {
    const errors = (u: unknown) => checkShape(RawTheme, { format: 2, utilities: u }).filter((m) => m.level === "error");
    expect(errors({ filters: true })).toEqual([]);
    expect(errors({ filters: { states: ["hover"], include: ["effects.blur.sm"] } })).toEqual([]);
    expect(checkShape(RawTheme.partial(), { format: 2, utilities: { filters: null } }).filter((m) => m.level === "error")).toEqual([]);
    expect(errors({ filter: true }).map((m) => m.fix).join()).toContain('did you mean "filters"?');
  });
});

// ---- Tailwind v4, pinned by hand (Q421: "short names follow Tailwind v4 where it has one"). `start` and `end` keep 4.1's names (4.2 writes `inset-s`, `inset-e`): a short never renames.

/** CSS property → its Tailwind 4.1 short(s) of that one property. Every catalogue short of one property must be here, and every property here must have exactly these. */
const TAILWIND: Record<string, string | string[]> = {
  padding: "p", paddingInline: "px", paddingBlock: "py", paddingTop: "pt", paddingRight: "pr", paddingBottom: "pb", paddingLeft: "pl", paddingInlineStart: "ps", paddingInlineEnd: "pe",
  margin: "m", marginInline: "mx", marginBlock: "my", marginTop: "mt", marginRight: "mr", marginBottom: "mb", marginLeft: "ml", marginInlineStart: "ms", marginInlineEnd: "me",
  gap: "gap", columnGap: "gap-x", rowGap: "gap-y",
  width: "w", height: "h", minWidth: "min-w", maxWidth: "max-w", minHeight: "min-h", maxHeight: "max-h",
  inset: "inset", insetInline: "inset-x", insetBlock: "inset-y", top: "top", right: "right", bottom: "bottom", left: "left", insetInlineStart: "start", insetInlineEnd: "end",
  zIndex: "z", aspectRatio: "aspect", overflow: "overflow", overflowX: "overflow-x", overflowY: "overflow-y",
  color: "text", backgroundColor: "bg", borderColor: "border", outlineColor: "outline", fill: "fill", stroke: "stroke", accentColor: "accent", caretColor: "caret", textDecorationColor: "decoration",
  fontSize: "text", fontFamily: "font", fontWeight: "font", lineHeight: "leading", letterSpacing: "tracking",
  borderRadius: "rounded", borderTopLeftRadius: "rounded-tl", borderTopRightRadius: "rounded-tr", borderBottomRightRadius: "rounded-br", borderBottomLeftRadius: "rounded-bl",
  borderWidth: "border", borderTopWidth: "border-t", borderRightWidth: "border-r", borderBottomWidth: "border-b", borderLeftWidth: "border-l", borderInlineWidth: "border-x", borderBlockWidth: "border-y",
  outlineWidth: "outline", outlineOffset: "outline-offset",
  boxShadow: "shadow", textShadow: "text-shadow", filter: ["drop-shadow", "blur"], backdropFilter: "backdrop-blur",
  opacity: "opacity",
  transitionDuration: "duration", transitionDelay: "delay", transitionTimingFunction: "ease", animation: "animate",
  cursor: "cursor", userSelect: "select", pointerEvents: "pointer-events",
  flexBasis: "basis", order: "order", textIndent: "indent", textUnderlineOffset: "underline-offset", textDecorationThickness: "decoration",
  borderTopColor: "border-t", borderRightColor: "border-r", borderBottomColor: "border-b", borderLeftColor: "border-l", borderInlineColor: "border-x", borderBlockColor: "border-y",
  borderInlineStartColor: "border-s", borderInlineEndColor: "border-e", borderBlockStartColor: "border-bs", borderBlockEndColor: "border-be",
  borderInlineStartWidth: "border-s", borderInlineEndWidth: "border-e", borderBlockStartWidth: "border-bs", borderBlockEndWidth: "border-be",
  borderStartStartRadius: "rounded-ss", borderStartEndRadius: "rounded-se", borderEndEndRadius: "rounded-ee", borderEndStartRadius: "rounded-es",
  marginBlockStart: "mbs", marginBlockEnd: "mbe", paddingBlockStart: "pbs", paddingBlockEnd: "pbe", insetBlockStart: "inset-bs", insetBlockEnd: "inset-be",
  minInlineSize: "min-inline", maxInlineSize: "max-inline", minBlockSize: "min-block", maxBlockSize: "max-block",
  scrollMargin: "scroll-m", scrollMarginInline: "scroll-mx", scrollMarginBlock: "scroll-my", scrollMarginTop: "scroll-mt", scrollMarginRight: "scroll-mr", scrollMarginBottom: "scroll-mb", scrollMarginLeft: "scroll-ml",
  scrollMarginInlineStart: "scroll-ms", scrollMarginInlineEnd: "scroll-me", scrollMarginBlockStart: "scroll-mbs", scrollMarginBlockEnd: "scroll-mbe",
  scrollPadding: "scroll-p", scrollPaddingInline: "scroll-px", scrollPaddingBlock: "scroll-py", scrollPaddingTop: "scroll-pt", scrollPaddingRight: "scroll-pr", scrollPaddingBottom: "scroll-pb", scrollPaddingLeft: "scroll-pl",
  scrollPaddingInlineStart: "scroll-ps", scrollPaddingInlineEnd: "scroll-pe", scrollPaddingBlockStart: "scroll-pbs", scrollPaddingBlockEnd: "scroll-pbe",
};
/** Tailwind 4.1's shorts that set several properties: short → the properties. */
const TAILWIND_COMPOUND: Record<string, string[]> = {
  size: ["width", "height"],
  "rounded-t": ["borderTopLeftRadius", "borderTopRightRadius"],
  "rounded-r": ["borderTopRightRadius", "borderBottomRightRadius"],
  "rounded-b": ["borderBottomLeftRadius", "borderBottomRightRadius"],
  "rounded-l": ["borderTopLeftRadius", "borderBottomLeftRadius"],
  "rounded-s": ["borderStartStartRadius", "borderEndStartRadius"],
  "rounded-e": ["borderStartEndRadius", "borderEndEndRadius"],
};
/** Properties whose keywords are Tailwind's whole class names under Tailwind's prefix (`items-center`): no short, as in Tailwind's markup, where a bare short would be a class of another property (`flex`). */
const TAILWIND_KEYWORD_PREFIX: Record<string, string> = {
  flex: "flex", flexDirection: "flex", flexWrap: "flex", flexGrow: "grow", flexShrink: "shrink", alignItems: "items", justifyContent: "justify", alignSelf: "self",
  objectFit: "object", whiteSpace: "whitespace", textAlign: "text", borderStyle: "border", outlineStyle: "outline",
};
/** Properties of a family Tailwind names by bare keywords only (`block`, `uppercase`, `italic`): no short in Tailwind either. */
const TAILWIND_BARE: readonly string[] = ["display", "position", "visibility", "textTransform", "fontStyle", "textDecorationLine"];
/** Properties the catalogue lists with no short, which Tailwind v4 does name. `inline` and `block` wait: a `layout.sizes` token at the domain's root would print the bare class `block` or `inline`, which `display` has. */
const TAILWIND_NOT_YET: Record<string, string> = {
  blockSize: "block", inlineSize: "inline", transitionProperty: "transition", columnWidth: "columns", backgroundImage: "bg",
};

/** Properties whose short is Refract's own, and the same word as a Tailwind class of another property: `transition` reads a named transition token and sets the shorthand, where Tailwind's `transition` sets transition-property (and a default duration and easing). */
const OWN_SAME_WORD: Record<string, string> = { transition: "transition" };
/** Properties Tailwind 4.1 has no utility for: no short in Tailwind either. */
const TAILWIND_NONE: readonly string[] = ["animationDelay", "animationDuration", "animationName", "animationTimingFunction", "columnRuleColor", "textEmphasisColor"];
/** Utilities Tailwind 4.1 and the model have, which the catalogue lists no row or short for yet (known gaps, M2.5.T4): the filter functions with no token kind, and `truncate` (a keyword of `textOverflow`, which no subsystem lists). Closing one removes it here. */
const KNOWN_GAPS: readonly string[] = ["brightness", "contrast", "grayscale", "saturate", "truncate"];

/** The faults of a catalogue against the pinned lists (both ways). */
function tailwindFaults(d: CatalogueData): string[] {
  const out: string[] = [];
  const own = (p: string) => (d.properties[p]?.shorts ?? []).filter((s) => s.properties.length === 1 && s.properties[0] === p).map((s) => s.short);
  for (const [p, tw] of Object.entries(TAILWIND)) {
    if (d.properties[p] === undefined) {
      out.push(`${p}: Tailwind names it ${String(tw)}, the catalogue does not list it`);
      continue;
    }
    const want = [tw].flat().sort();
    const have = own(p).sort();
    if (want.join() !== have.join()) out.push(`${p}: Tailwind's short is ${want.join(", ")}, the catalogue's ${have.join(", ") || "none"}`);
  }
  for (const [short, ps] of Object.entries(TAILWIND_COMPOUND)) {
    const found = Object.values(d.properties).flatMap((e) => e.shorts).find((s) => s.short === short && s.properties.length > 1);
    if (found === undefined || [...found.properties].sort().join() !== [...ps].sort().join()) out.push(`${short}: Tailwind's sets ${ps.join(", ")}, the catalogue's ${found?.properties.join(", ") ?? "is missing"}`);
  }
  for (const [p, prefix] of Object.entries(TAILWIND_KEYWORD_PREFIX)) {
    const e = d.properties[p];
    if (e === undefined) out.push(`${p}: Tailwind names it ${prefix}-…, the catalogue does not list it`);
    else if (e.shorts.length > 0 || Object.keys(e.keywords).length === 0) out.push(`${p}: Tailwind's classes are ${prefix}-<keyword>, the catalogue has ${e.shorts.length > 0 ? `the short ${e.shorts[0]!.short}` : "no keyword"}`);
    else for (const k of Object.keys(e.keywords)) if (k !== prefix && !k.startsWith(`${prefix}-`)) out.push(`${p}: the class ${k} is not Tailwind's ${prefix}-…`);
  }
  for (const p of TAILWIND_BARE) if (d.properties[p] === undefined || d.properties[p]!.shorts.length > 0) out.push(`${p}: Tailwind has no short for it, the catalogue ${d.properties[p] ? "has one" : "does not list it"}`);
  for (const [p, tw] of Object.entries(TAILWIND_NOT_YET)) if (d.properties[p] === undefined || d.properties[p]!.shorts.length > 0) out.push(`${p}: listed as not yet named ${tw}; move it to TAILWIND`);
  // the other way: every short the catalogue has is a pinned one
  for (const [p, e] of Object.entries(d.properties))
    for (const s of e.shorts) {
      const pinned = s.properties.length === 1 ? [TAILWIND[p] ?? [], OWN_SAME_WORD[p] ?? []].flat().includes(s.short) : TAILWIND_COMPOUND[s.short] !== undefined;
      if (!pinned) out.push(`${p}: the short ${s.short} is not Tailwind's (pin it, or name it as Tailwind does)`);
    }
  for (const [p, w] of Object.entries(OWN_SAME_WORD)) if (own(p).join() !== w) out.push(`${p}: its own short ${w} is missing from the catalogue`);
  for (const p of TAILWIND_NONE) if (d.properties[p] === undefined || d.properties[p]!.shorts.length > 0) out.push(`${p}: Tailwind has no utility for it, the catalogue ${d.properties[p] ? "has a short" : "does not list it"}`);
  for (const g of KNOWN_GAPS) if (Object.values(d.properties).some((e) => e.shorts.some((x) => x.short === g) || g in e.keywords)) out.push(`${g}: listed as a known gap, but the catalogue has it: remove it from KNOWN_GAPS`);
  // and every property has its Tailwind status written (named, not yet, 4.2 note, own word, or Tailwind has none)
  const written = new Set([...Object.keys(TAILWIND), ...Object.keys(TAILWIND_KEYWORD_PREFIX), ...TAILWIND_BARE, ...Object.keys(TAILWIND_NOT_YET), ...Object.keys(OWN_SAME_WORD), ...TAILWIND_NONE]);
  for (const p of Object.keys(d.properties)) if (!written.has(p)) out.push(`${p}: no Tailwind status written (named, not yet, own word, or none)`);
  return out;
}

describe("short names pinned against Tailwind 4.1 (M2.5.T1.S1 item 3)", () => {
  it("the catalogue agrees with the pinned list, both ways (the subsystems' rows, and the published file)", () => {
    expect(tailwindFaults(catalogueData(SUBSYSTEMS))).toEqual([]);
    expect(tailwindFaults(data())).toEqual([]);
  });
  it("a changed short fails, and so does a missing property", () => {
    const d = data();
    const changed = structuredClone(d) as unknown as { properties: Record<string, { shorts: { short: string }[] }> };
    changed.properties["paddingInline"]!.shorts[0]!.short = "pi";
    expect(tailwindFaults(changed as unknown as CatalogueData)).toEqual(["paddingInline: Tailwind's short is px, the catalogue's pi", "paddingInline: the short pi is not Tailwind's (pin it, or name it as Tailwind does)"]);
    const missing = structuredClone(d) as unknown as { properties: Record<string, unknown> };
    delete missing.properties["accentColor"];
    expect(tailwindFaults(missing as unknown as CatalogueData)).toEqual(["accentColor: Tailwind names it accent, the catalogue does not list it"]);
    const unwritten = structuredClone(d) as unknown as { properties: Record<string, unknown> };
    unwritten.properties["madeUpProperty"] = d.properties["columnWidth"];
    expect(tailwindFaults(unwritten as unknown as CatalogueData)).toEqual(["madeUpProperty: no Tailwind status written (named, not yet, own word, or none)"]);
  });
  it("the known gaps are not in the catalogue yet", () => {
    expect(KNOWN_GAPS).toHaveLength(5);
  });
});
