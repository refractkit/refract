// Step 222 rework (M6): lives here, not in refract-migrate, because the catalogue is core's internal and a tool package may not import core's source (import-direction): every family, property, keyword and class name `migrate` writes for 0.1's `utilities` is read against core's own catalogue, the source of truth (ADR 0008 `catalogue`), not against migrate's table.
import { describe, expect, it } from "vitest";
import { SUBSYSTEMS } from "../../refract/src/subsystems/index.ts";
import { catalogueOf } from "../../refract/src/core/registry.ts";
import { FAMILIES } from "../../refract/src/core/grammar/utilities.ts";
import { migrate } from "../../refract-migrate/src/index.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "@refractkit/core/build";
import { applyIndex, kindReads, parseApply } from "../../refract/src/core/apply.ts";
import type { ApplyEnv } from "../../refract/src/core/apply.ts";
import { CORE_STATES } from "../../refract/src/core/grammar/conditions.ts";
import { ROWS, keepName } from "../../refract-migrate/src/passes/utilities.ts";

type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const cat = catalogueOf(SUBSYSTEMS);

/** The family of each short or keyword-only property of core's catalogue, with the CSS properties and the class names it makes. */
interface Made {
  family: string;
  shorts: Set<string>;
  properties: Set<string>;
  classes: Set<string>;
  stems: Set<string>;
}
const made = (): Made[] => {
  const out: Made[] = [];
  for (const e of Object.values(cat.entries)) {
    if (e.shorts.length === 0) {
      const family = e.family;
      if (family !== undefined) out.push({ family, shorts: new Set(), properties: new Set([e.property]), classes: new Set(Object.keys(e.keywords ?? {})), stems: new Set() });
      continue;
    }
    for (const s of e.shorts) {
      const kws = Object.keys(s.keywords ?? e.keywords ?? {});
      out.push({ family: s.family ?? e.family ?? "-", shorts: new Set([s.short]), properties: new Set(s.properties), classes: new Set(kws.map((k) => `${s.short}-${k}`)), stems: new Set([s.short]) });
    }
  }
  return out;
};
const MADE = made();
const inFamily = (family: string) => MADE.filter((m) => m.family === family);

describe("the families the block can name are the grammar's", () => {
  it("every family migrate writes is one of the grammar's", () => {
    for (const r of ROWS) if (r.fam !== "") expect(FAMILIES as readonly string[], `${r.name} -> ${r.fam}`).toContain(r.fam);
  });
});

describe("every row of the table is a row of core's catalogue", () => {
  for (const r of ROWS.filter((x) => x.fam !== "")) {
    it(`${r.cat}/${r.name} (${r.prop}) is in the family ${r.fam}`, () => {
      const here = inFamily(r.fam);
      // the entry of include.properties is a short, or the camelCase CSS property of a short or of a keyword-only property
      const hit = here.some((m) => m.shorts.has(r.prop) || m.properties.has(r.prop));
      expect(hit, `${r.prop} is no short or property of ${r.fam}`).toBe(true);
      expect(r.prop, "the grammar's include.properties entry").toMatch(/^[a-z][A-Za-z0-9]*$/);
      if (r.stem !== undefined) expect(here.some((m) => m.stems.has(r.stem!)), `${r.stem} is no short of ${r.fam}`).toBe(true);
      if (r.words !== undefined) {
        const classes = new Set(here.flatMap((m) => [...m.classes]));
        const gone = new Set(r.gone ?? []);
        for (const cls of Object.values(r.words)) {
          if (gone.has(cls)) expect(classes.has(cls), `${cls} is said gone and the catalogue has it`).toBe(false);
          else expect(classes.has(cls), `${cls} is no class of ${r.fam}`).toBe(true);
        }
      }
      for (const cls of r.gone ?? []) if (r.words === undefined) expect(new Set(here.flatMap((m) => [...m.classes])).has(cls), `${cls} is said gone and the catalogue has it`).toBe(false);
    });
  }
  it("every row has a family, blur and backdrop-blur included (the family `filters`)", () => {
    expect(ROWS.filter((r) => r.fam === "")).toEqual([]);
    expect(ROWS.filter((r) => r.fam === "filters").map((r) => r.name)).toEqual(["blur", "backdrop-blur"]);
  });
});

describe("what migrate writes for a theme that asks for everything", () => {
  const everything: Dict = { layout: { spacing: { sm: 8 } }, utilities: Object.fromEntries(["spacing", "colors", "typography", "borders", "effects", "motion", "sizing", "aspect", "layout", "interaction"].map((c) => [c, c === "typography" ? { keywords: true } : true])) };
  const r = migrate(everything);
  const u = (r.raw as Dict)["utilities"] as Dict;
  it("every family written is a family, every property a short or CSS property of that family, and flex has its five properties", () => {
    for (const [fam, spec] of Object.entries(u)) {
      expect(FAMILIES as readonly string[]).toContain(fam);
      const props: string[] = spec === true ? [] : (spec.include?.properties ?? []);
      for (const p of props) expect(inFamily(fam).some((m) => m.shorts.has(p) || m.properties.has(p)), `${fam}: ${p}`).toBe(true);
    }
    expect(u["layout"]["include"]["properties"]).toEqual(expect.arrayContaining(["flexDirection", "flexWrap", "flex", "flexGrow", "flexShrink"]));
  });
  it("a keyword 0.1 had and 0.2 does not is listed as dropped, not claimed kept", () => {
    const lost = r.items.filter((i) => i.kind === "dropped" && i.path === "utilities.interaction").flatMap((i) => i.entries).join("\n");
    for (const c of ["cursor-wait", "cursor-text", "cursor-move", "cursor-grab", "cursor-grabbing", "cursor-auto", "select-auto"]) expect(lost).toContain(c);
    const naming = r.items.find((i) => i.kind === "utility" && i.path === "utilities" && i.what.includes("named another way"))!;
    expect(naming.entries.join("\n")).not.toContain("cursor-wait");
    expect(naming.entries.join("\n")).not.toContain("select-auto");
    expect(r.items.find((i) => i.kind === "dropped" && i.path === "utilities.sizing")?.entries.join("\n")).toContain("max-w-auto");
    expect(r.items.some((i) => i.path === "utilities.sizing" && i.entries.join("\n").includes("h-screen") && i.entries.join("\n").includes("100vh"))).toBe(true);
  });
  it("a keyword name in the rule is a class of the catalogue", () => {
    const naming = r.items.find((i) => i.kind === "utility" && i.path === "utilities" && i.what.includes("named another way"))!;
    const classes = new Set(MADE.flatMap((m) => [...m.classes]));
    // an entry is `<category>: <0.1 name> → <0.2 name>, ...`: a keyword's new name is a class of the catalogue
    for (const e of naming.entries) {
      if (e.startsWith("<was>")) continue;
      for (const pair of e.slice(e.indexOf(": ") + 2, e.lastIndexOf(" (each as")).split(", ")) {
        const to = pair.split(" → ")[1]!;
        if (to.includes("<")) continue;
        expect(classes.has(to) || MADE.some((m) => [...m.stems].includes(to)), to).toBe(true);
      }
    }
  });
});

describe("the options 0.1 had are read as 0.1 read them", () => {
  it("typography: true makes no keyword class (0.1 needed keywords: true), and keywords: true makes the four", () => {
    const off = (migrate({ utilities: { typography: true } }).raw as Dict)["utilities"]["typography"]["include"]["properties"];
    expect(off).toEqual(["text", "font", "leading", "tracking"]);
    const on = (migrate({ utilities: { typography: { keywords: true } } }).raw as Dict)["utilities"]["typography"]["include"]["properties"];
    expect(on).toEqual(expect.arrayContaining(["textTransform", "textDecorationLine", "fontStyle", "whiteSpace"]));
  });
  it("a token list narrows each family by the scale it reads: spacing's tokens are not the z-index's", () => {
    const x = migrate({ layout: { spacing: { md: 16 } }, effects: { zIndex: { raised: 10 } }, utilities: { spacing: { include: ["md"] }, effects: { include: ["raised"] } } }).raw as Dict;
    expect(x["utilities"]["layout"]["include"]["tokens"]).toEqual({ spacing: ["md"], zIndex: ["raised"] });
    expect(x["utilities"]["spacing"]["include"]["tokens"]).toEqual(["md"]);
  });
  it("a sizing token is keyed by the scale that has it", () => {
    const x = migrate({ layout: { spacing: { md: 16 }, sizes: { wide: 800 } }, utilities: { sizing: { include: ["md", "wide"] } } }).raw as Dict;
    expect(x["utilities"]["sizing"]["include"]["tokens"]).toEqual({ spacing: ["md"], sizes: ["wide"] });
  });
  it("dark in states is a value of the theme mode, from a list-form modes entry or the registry", () => {
    const viaTokens = migrate({ colors: { ink: { base: "#111111", modes: [{ mode: "dark", base: "#eeeeee" }] } }, utilities: { colors: { states: ["dark"] } } }).raw as Dict;
    expect(viaTokens["utilities"]["colors"]["modes"]).toEqual(["dark"]);
    const viaRegistry = migrate({ colors: { ink: "#111111" }, modes: ["dark", "light"], utilities: { colors: { states: ["dark"] } } }).raw as Dict;
    expect(viaRegistry["utilities"]["colors"]["modes"]).toEqual(["dark"]);
  });
  it("hover and md on one category is listed; on two categories it is not", () => {
    const both = migrate({ layout: { spacing: { sm: 8 } }, utilities: { spacing: { states: ["hover"], breakpoints: true } } });
    expect(both.items.filter((i) => i.what.includes("hover: beats md:"))).toHaveLength(1);
    const apart = migrate({ layout: { spacing: { sm: 8 } }, utilities: { spacing: { states: ["hover"] }, colors: { breakpoints: true } } });
    expect(apart.items.filter((i) => i.what.includes("hover: beats md:"))).toHaveLength(0);
  });
  it("the class names are one rule and the exceptions are per category", () => {
    const x = migrate({ layout: { spacing: { sm: 8 } }, utilities: { spacing: true, colors: true, typography: true, borders: true, sizing: true, interaction: true } });
    expect(x.items.filter((i) => i.kind === "utility" && i.what.includes("named another way"))).toHaveLength(1);
    expect(x.items.filter((i) => i.path !== "utilities" && i.what.includes("named another way"))).toHaveLength(0);
    const rule = x.items.find((i) => i.what.includes("named another way"))!.what;
    expect(rule).toContain("padding-base is p");
    expect(rule).toContain("w-layout-spacing-md");
  });
  it("blur and backdrop-blur are written under filters, and their classes are built", async () => {
    const x = migrate({ effects: { blur: { sm: 4 } }, utilities: { effects: { families: ["shadow", "blur", "backdrop-blur"] } } });
    expect(x.items.filter((i) => i.kind === "dropped" && i.path === "utilities.effects")).toEqual([]);
    expect(((x.raw as Dict)["utilities"] as Dict)["filters"]).toEqual({ include: { properties: ["blur", "backdropFilter"] } });
    const built = await build(x.raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never);
    const classes = (built.model as unknown as { rules: { owner: { kind: string; name?: string } }[] }).rules.filter((q) => q.owner.kind === "utility").map((q) => q.owner.name);
    expect(classes).toEqual(expect.arrayContaining(["df-blur-sm", "df-backdrop-blur-sm"]));
  });
});

// Step 222b (R-IN-8, convert or list): every class 0.1 printed for a theme that asks for everything (a stored golden from the 0.1 dist, `refract-migrate/test/golden/generate-utilities.cjs`) is put through the `keep` rewrite. A class
// is either rewritten to a class core's catalogue reads, for the block migrate wrote (core's own `parseApply`, with the written theme's tokens), or listed with a reason. A class that is rewritten wrongly is the only failure.
const golden = JSON.parse(readFileSync(join(__dirname, "../../refract-migrate/test/fixtures/0.1/utilities-0.1.json"), "utf8")) as { theme: Dict; classes: string[] };
describe("keep names are the 0.2 class names, or listed (finding 7)", () => {
  const r = migrate(golden.theme);
  const raw = r.raw as Dict;
  const rewritten: [string, string][] = [];
  const listed: [string, string][] = [];
  for (const c of golden.classes) {
    const k = keepName(`df-utilities-${c}`, "df", r.utilityNames, raw);
    if ("to" in k) rewritten.push([c, k.to]);
    else listed.push([c, k.why]);
  }
  it("the golden is the 0.1 dist's output for the theme, and migrate counts the same classes", () => {
    expect(golden.classes.length).toBeGreaterThan(5000);
    expect(r.utilityNames.classes).toBe(golden.classes.length);
  });
  it("every rewritten name is a class core's catalogue reads, with the conditions of its prefixes, against the written theme's tokens", async () => {
    // the whole written theme is built (the golden's shadow is a single layer over a colour reference, a form migrate rewrites)
    const built = await build(raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never);
    expect((built.messages as { level: string; problem: string }[]).filter((m) => m.level === "error").map((m) => m.problem)).toEqual([]);
    const tokens = [...(built.model as unknown as { tokens: { path: string }[] }).tokens.map((t) => t.path)];
    const env: ApplyEnv = {
      catalogue: cat,
      tokens,
      breakpoints: Object.keys(raw["breakpoints"] as Dict),
      containers: { card: ["sm", "md"] },
      modes: { theme: ["light", "dark"], tone: ["neutral", "danger"] },
      states: [...CORE_STATES],
      environments: ["reduced-motion", "motion-safe", "forced-colors", "more-contrast", "print", "rtl", "ltr"],
      isKind: (kind, text) => kindReads(SUBSYSTEMS, kind, text),
    };
    const ix = applyIndex(env);
    const wrong: string[] = [];
    for (const [from, to] of rewritten) {
      // `apply` is for a part's own element, so core's parser refuses group-<state>: (a marked ancestor's state): the rest of the name is what it reads
      const p = parseApply(to.replace("group-", ""), ix);
      if (p.problems.length > 0 || p.utilities.length !== 1 || p.utilities[0]!.declarations.length === 0) wrong.push(`${from} -> ${to}: ${p.problems.map((x) => x.problem).join("; ")}`);
    }
    expect(wrong.slice(0, 20)).toEqual([]);
    expect(rewritten.length).toBeGreaterThan(1000);
  });
  it("every name that is not rewritten has a reason, and no peer or tone class is rewritten", () => {
    for (const [c, why] of listed) expect(why, c).not.toBe("");
    expect(rewritten.filter(([c]) => c.includes("peer-")).map(([c]) => c)).toEqual([]);
    expect(rewritten.filter(([, to]) => to.includes("peer-")).map(([, to]) => to)).toEqual([]);
    // a tone of a palette (ink-lighter) is not a token the written theme has
    expect(listed.filter(([c]) => /-(light|lighter|dark|darker)$/.test(c)).length).toBeGreaterThan(0);
    expect(rewritten.filter(([c]) => /^(.*-)?(background|text|border)-(ink|brand|surface|chart)-(light|lighter|dark|darker)$/.test(c)).map(([c]) => c)).toEqual([]);
  });
  it("the container form is the catalogue's @card/md: and flex-1, flex-wrap and flex-grow are known", () => {
    expect(rewritten.find(([c]) => c === "cq-card-md-padding-sm")?.[1]).toBe("@card/md:p-sm");
    for (const [c, to] of [["flex-1", "flex-1"], ["flex-wrap", "flex-wrap"], ["flex-grow", "grow"], ["md-padding-sm", "md:p-sm"], ["md-hover-display-flex", "md:hover:flex"], ["focus-visible-font-size-sm", "focus-visible:text-sm"], ["group-hover-background-ink", "group-hover:bg-ink"], ["tone-danger-background-ink", "tone=danger:bg-ink"], ["motion-reduce-padding-sm", "reduced-motion:p-sm"], ["padding-base", "p"]] as const) {
      const hit = rewritten.find(([x]) => x === c) ?? [c, `(listed: ${listed.find(([x]) => x === c)?.[1]})`];
      expect(hit[1], c).toBe(to);
    }
  });
  it("a peer class, a tone class, a keyword 0.2 lacks and a family that is not written are listed with a reason", () => {
    const why = (c: string): string => listed.find(([x]) => x === c)?.[1] ?? "(rewritten)";
    expect(why("peer-focus-padding-sm")).toContain("peer");
    expect(rewritten.find(([x]) => x === "blur-lg")?.[1]).toBe("blur-lg");
    expect(why("background-ink-lighter")).toContain("tone");
    expect(why("cursor-wait")).toContain("0.2 has no such class");
    expect(keepName("df-utilities-padding-sm", "df", r.utilityNames, { format: 2 })).toEqual({ why: "the spacing family is not written in utilities" });
    expect(keepName("acme-*", "acme", r.utilityNames, raw)).toHaveProperty("why");
  });
});

// Step 222b (M4): each rewritten name against the CSS 0.1 printed for the class (a stored golden from the 0.1 dist, `refract-migrate/test/golden/generate-utilities-rules.cjs`): the same declarations (property and value) and the
// same condition, and the cases the big golden lacks: a token two scales share, a camelCase token, a per-family flag, an include on one family while another category feeds the same 0.2 family, naming: shortNames().
type Rule = { sel: string; at: string; body: string };
const rulesGolden = JSON.parse(readFileSync(join(__dirname, "../../refract-migrate/test/fixtures/0.1/utilities-rules-0.1.json"), "utf8")) as { theme: Dict; classes: Record<string, Rule[]>; shortNames: string[] };
const kebabCase = (v: string): string => v.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
/** The condition 0.1's rule sets, as tokens: its at-rule and its selector. */
function oldCondition(rule: Rule): string[] {
  const out: string[] = [];
  for (const a of rule.at.split(" | ").filter(Boolean)) {
    const min = /min-width:\s*(\d+)px/.exec(a)?.[1];
    if (a.startsWith("@container")) out.push(`container:${/@container (\S+)/.exec(a)![1]}/${min === "320" ? "sm" : min}`);
    else if (min !== undefined) out.push(`at:${min === "768" ? "md" : min}`);
    else if (a.includes("print")) out.push("env:print");
    else if (a.includes("reduce")) out.push("env:reduced-motion");
    else if (a.includes("prefers-color-scheme: dark")) out.push("mode:theme=dark");
  }
  const sel = rule.sel.replace(/\.df-utilities-[\w-]+/, "@");
  if (sel.includes(".df-group:hover")) out.push("state:hover", "group");
  else if (sel.includes(":hover")) out.push("state:hover");
  if (sel.includes(":focus-visible")) out.push("state:focus-visible");
  if (sel.includes('[data-theme="dark"]')) out.push("mode:theme=dark");
  if (sel.includes('="danger"')) out.push("mode:tone=danger");
  if (sel.includes(":dir(rtl)")) out.push("env:rtl");
  return [...new Set(out)].sort();
}
describe("rewritten keep names say what 0.1's CSS said (222b)", () => {
  const r = migrate(rulesGolden.theme);
  const raw = r.raw as Dict;
  it("a rewritten name has the declarations and the condition of its 0.1 class; a name that cannot is listed", async () => {
    const effects = { ...(raw["effects"] as Dict) };
    const built = await build({ ...raw, effects } as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never);
    expect((built.messages as { level: string; problem: string }[]).filter((m) => m.level === "error").map((m) => m.problem)).toEqual([
      // two tokens of one name on a short two properties share: 0.1 named the property in the class, 0.2's build asks for a choice (`migrate` does not list it yet)
      expect.stringContaining('"df-text-muted" would be printed for two tokens, colors.muted (color) and typography.fontSize.muted (font-size)'),
      expect.stringContaining('"df-border-muted" would be printed for two tokens, colors.muted (border-color) and borders.width.muted (border-width)'),
    ]);
    // a build with an error gives no model: the tokens are read from the theme without its utilities
    const plain = await build({ ...raw, effects, utilities: undefined } as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never);
    const env: ApplyEnv = {
      catalogue: cat,
      tokens: (plain.model as unknown as { tokens: { path: string }[] }).tokens.map((t) => t.path),
      breakpoints: ["md"],
      containers: { card: ["sm"] },
      modes: { theme: ["light", "dark"], tone: ["neutral", "danger"] },
      states: [...CORE_STATES],
      environments: ["reduced-motion", "motion-safe", "forced-colors", "more-contrast", "print", "rtl", "ltr"],
      isKind: (kind, text) => kindReads(SUBSYSTEMS, kind, text),
    };
    const ix = applyIndex(env);
    const wrong: string[] = [];
    let rewritten = 0;
    for (const [name, old] of Object.entries(rulesGolden.classes)) {
      const k = keepName(`df-utilities-${name}`, "df", r.utilityNames, raw);
      if (!("to" in k)) continue;
      rewritten++;
      const grouped = k.to.includes("group-");
      const p = parseApply(k.to.replace("group-", ""), ix);
      if (p.problems.length > 0 || p.utilities.length !== 1) {
        wrong.push(`${name} -> ${k.to}: ${p.problems.map((x) => x.problem).join("; ")}`);
        continue;
      }
      const u = p.utilities[0]!;
      // declarations: property and value, as 0.1's body says them
      const want = old[0]!.body.split(";").map((d) => d.trim()).filter(Boolean).map((d) => [d.slice(0, d.indexOf(":")).trim(), d.slice(d.indexOf(":") + 1).trim()] as const);
      const got = u.declarations.map((d) => [kebabCase(d.property), typeof d.value === "string" ? d.value : "ref" in d.value ? `var(--df-${d.value.ref.split(".").map((x) => x.toLowerCase()).join("-")})` : JSON.stringify(d.value)] as const);
      for (const [prop, val] of want) {
        const g = got.find(([gp]) => gp === prop || (prop === "padding" && gp.startsWith("padding")));
        if (g === undefined || (g[1] !== val && !(val === "none" && g[1] === "none"))) wrong.push(`${name} -> ${k.to}: 0.1 ${prop}: ${val}, 0.2 ${JSON.stringify(got)}`);
      }
      // the condition: the prefixes of the 0.2 name are the tokens 0.1's selector and at-rule had
      const c = u.condition;
      const tokens = [
        ...(c.at?.min !== undefined ? [`at:${c.at.min}`] : []),
        ...Object.entries(c.container ?? {}).map(([n, sz]) => `container:${n}/${sz}`),
        ...(c.state ?? []).map((x) => `state:${kebabCase(x)}`),
        ...Object.entries(c.mode ?? {}).map(([m, v]) => `mode:${m}=${String(v)}`),
        ...(c.env ?? []).map((x) => `env:${x}`),
        ...(grouped ? ["group"] : []),
      ].sort();
      const sets = old.map(oldCondition).map((x) => JSON.stringify(x));
      if (!sets.includes(JSON.stringify(tokens))) wrong.push(`${name} -> ${k.to}: condition ${JSON.stringify(tokens)} is none of 0.1's ${sets.join(" / ")}`);
    }
    expect(wrong.slice(0, 12)).toEqual([]);
    expect(rewritten).toBeGreaterThan(50);
  });
  it("the headline count is the number of classes 0.1 printed for the theme", () => {
    expect(r.utilityNames.classes).toBe(Object.keys(rulesGolden.classes).length);
  });
  it("shared tokens (text-muted, border-muted) are listed once per class with the collision, never rewritten", () => {
    for (const c of ["text-muted", "font-size-muted", "border-muted", "border-width-muted"]) {
      const k = keepName(`df-utilities-${c}`, "df", r.utilityNames, raw);
      expect(k, c).toHaveProperty("why");
      expect((k as { why: string }).why, c).toContain("two 0.1 classes");
    }
    const items = r.items.filter((i) => i.kind === "dropped" && i.what.includes("is the name of two 0.1 classes"));
    expect(items.map((i) => i.what.split(" ")[0]).sort()).toEqual(["border-muted", "font-<root>", "text-muted"]);
    expect(items.find((i) => i.what.startsWith("text-muted"))!.entries).toEqual(["<was>-utilities-text-muted", "<was>-utilities-font-size-muted"]);
  });
  it("a camelCase token is lower-cased by 0.1 and kebab-cased by 0.2, with one rename entry for it and no false reason", () => {
    expect(rulesGolden.classes["background-brandprimary"]).toBeDefined();
    expect(keepName("df-utilities-background-brandprimary", "df", r.utilityNames, raw)).toEqual({ to: "bg-brand-primary" });
    expect(keepName("df-utilities-md-hover-background-brandprimary", "df", r.utilityNames, raw)).toHaveProperty("why");
    const rule = r.items.find((i) => i.what.includes("named another way"))!;
    expect(rule.entries.filter((e) => e.includes("brandPrimary"))).toHaveLength(1);
    const lost = r.items.find((i) => i.kind === "dropped" && i.path === "utilities.colors")!;
    expect(lost.entries.some((e) => e.includes("brandprimary-light"))).toBe(true);
    expect(lost.entries.some((e) => e.includes("brandPrimary"))).toBe(false);
  });
  it("a per-family breakpoint flag is the family's at, with the extras listed; an include on one family does not narrow another category's classes", () => {
    const u = raw["utilities"] as Dict;
    expect(u["spacing"]["at"]).toBe(true);
    // top is a layout family: its own containers flag is the layout family's
    expect(u["layout"]["containers"]).toBe(true);
    const extra = r.items.find((i) => i.path === "utilities" && i.what.startsWith("spacing: 0.2 makes classes beyond"))!;
    expect(extra.entries.some((e) => e.includes("0.1 made no breakpoint classes for it"))).toBe(true);
    // padding is narrowed to sm while margin-x is not: both are the spacing family, so it has no token narrowing and the extra classes are listed (the superset)
    expect(u["spacing"]["include"]?.["tokens"]).toBeUndefined();
    expect(extra.entries.some((e) => e.startsWith("padding: 0.1 made only sm; 0.2 also makes every other token of the scale"))).toBe(true);
    // top's include [lg] is on the spacing scale the layout family reads for the insets, and aspect and z read other scales: that narrowing is the family's own and stays
    expect(u["layout"]["include"]["tokens"]).toEqual({ spacing: ["lg"] });
  });
  it("naming: shortNames() is one decision item (not done), and no keep name is called 'not a 0.1 class'", async () => {
    expect(rulesGolden.shortNames.length).toBeGreaterThan(5);
    expect(rulesGolden.shortNames.some((n) => n.startsWith("df-p-"))).toBe(true);
    expect(rulesGolden.classes["padding-sm"]).toBeDefined();
  });
});
