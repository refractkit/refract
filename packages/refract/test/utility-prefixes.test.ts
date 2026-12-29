// M2.5.T1.S6 (step 111): utility names, the condition prefixes (ADR 0007 decision 4's Conditions table, ADR 0012 decision 2).
import { describe, expect, it } from "vitest";
import catalogueJson from "../schema/catalogue.v1.json";
import type { CatalogueData } from "../src/query";
import { build } from "../src/build";
import { utilityName } from "../src/core/names/utility";
import { conditionPrefix, cssEscape, prefixNamespace } from "../src/core/names/prefixes";
import type { PrefixNamespace, UtilityConditions } from "../src/core/names/prefixes";
import { CORE_STATES } from "../src/core/grammar/conditions";

const catalogue: CatalogueData = catalogueJson;
const TOKENS = ["layout.spacing.md", "colors.surface"];
const NS: PrefixNamespace = {
  breakpoints: ["sm", "md", "lg"],
  containers: { card: ["sm", "md"], sidebar: ["md"] },
  modes: { theme: ["light", "dark"], density: ["comfy", "compact"], size: ["sm", "lg"], tone: ["md", "loud"], dense: [] },
  states: [...CORE_STATES.slice(0, 18), "busy", ...CORE_STATES.slice(18)],
  members: { "aria-pressed": "pressed", "aria-checked=mixed": "indeterminate", "data-state=open": "open", "aria-busy": "busy" },
};
const pre = (c: UtilityConditions, ns: PrefixNamespace = NS): string => {
  const r = conditionPrefix(c, ns);
  if (typeof r !== "string") throw new Error(`${r.error.problem}; ${r.error.fix}`);
  return r;
};
const fails = (c: UtilityConditions): string => {
  const r = conditionPrefix(c, NS);
  if (typeof r === "string") throw new Error(`expected an error, got ${r}`);
  return `${r.error.problem}; ${r.error.fix}`;
};

describe("conditionPrefix: one prefix kind per row of the table", () => {
  it("at: md, max-md, only-md, md-to-lg", () => {
    expect(pre({ at: { min: "md" } })).toBe("md");
    expect(pre({ at: { max: "md" } })).toBe("max-md");
    expect(pre({ at: { only: "md" } })).toBe("only-md");
    expect(pre({ at: { min: "md", max: "lg" } })).toBe("md-to-lg");
  });
  it("container: @card/md, @card/max-md, @card/only-md, @card/sm-to-md", () => {
    expect(pre({ container: { card: { min: "md" } } })).toBe("@card/md");
    expect(pre({ container: { card: { max: "md" } } })).toBe("@card/max-md");
    expect(pre({ container: { card: { only: "md" } } })).toBe("@card/only-md");
    expect(pre({ container: { card: { min: "sm", max: "md" } } })).toBe("@card/sm-to-md");
  });
  it("data: name=value, a bare name is present", () => {
    expect(pre({ data: { side: "top" } })).toBe("data-side=top");
    expect(pre({ data: { loading: true } })).toBe("data-loading");
    expect(pre({ data: { loading: "" } })).toBe("data-loading");
  });
  it("aria: bare is =\"true\", a value is name=value; a state's aria form is written by name", () => {
    expect(pre({ aria: { sort: "ascending" } })).toBe("aria-sort=ascending");
    expect(pre({ aria: { invalid: true } })).toBe("aria-invalid");
    expect(pre({ aria: { invalid: "true" } })).toBe("aria-invalid");
    expect(fails({ aria: { pressed: true } })).toBe('"aria-pressed" is a member of the state pressed; write "pressed"');
    expect(fails({ aria: { pressed: "true" } })).toBe('"aria-pressed" is a member of the state pressed; write "pressed"');
    expect(fails({ aria: { checked: "mixed" } })).toBe('"aria-checked=mixed" is a member of the state indeterminate; write "indeterminate"');
    expect(fails({ aria: { busy: true } })).toBe('"aria-busy" is a member of the state busy; write "busy"');
  });
  it("mode: a bare value; name=value when the value is also a breakpoint, container size, state or another mode's value", () => {
    expect(pre({ mode: { theme: "dark" } })).toBe("dark");
    expect(pre({ mode: { density: "compact" } })).toBe("compact");
    expect(pre({ mode: { size: "sm" } })).toBe("size=sm"); // a breakpoint
    expect(pre({ mode: { size: "lg" } })).toBe("size=lg");
    expect(pre({ mode: { tone: "md" } })).toBe("tone=md");
    expect(pre({ mode: { tone: "loud" } })).toBe("loud");
    expect(pre({ mode: { dense: true } })).toBe("dense");
  });
  it("mode name=value forced by a breakpoint clash, and only then", () => {
    const ns = { ...NS, breakpoints: ["md", "lg"] };
    expect(pre({ mode: { size: "sm" } }, ns)).toBe("size=sm"); // still a container size of card
    expect(pre({ mode: { size: "sm" } }, { ...ns, containers: {} })).toBe("sm");
    expect(pre({ mode: { size: "lg" } }, ns)).toBe("size=lg");
  });
  it("group: group- before a state, an alias, a data- or an aria- form", () => {
    expect(pre({ group: { state: ["hover"] } })).toBe("group-hover");
    expect(pre({ group: { state: ["busy"] } })).toBe("group-busy");
    expect(pre({ group: { data: { state: "closed" } } })).toBe("group-data-state=closed");
    expect(fails({ group: { data: { state: "open" } } })).toBe('"group-data-state=open" is a member of the state open; write "group-open"');
    expect(fails({ group: { aria: { busy: true } } })).toBe('"group-aria-busy" is a member of the state busy; write "group-busy"');
    expect(pre({ group: { aria: { sort: "ascending" } } })).toBe("group-aria-sort=ascending");
  });
  it("group- never over env or print", () => {
    expect(fails({ group: { state: ["print"] } })).toContain("group- never reads env or print (print)");
    expect(fails({ group: { state: ["reduced-motion"] } })).toContain("group- never reads env or print (reduced-motion)");
  });
  it("print and env outside group- are not states, with the way to write them", () => {
    expect(fails({ state: ["print"] })).toBe('"print" is not a state; set print: true');
    expect(fails({ state: ["rtl"] })).toBe('"rtl" is not a state; set dir: "rtl"');
    expect(fails({ state: ["reduced-motion"] })).toBe('"reduced-motion" is an env value, not a state; write it under env');
  });
  it("inside group-: data, then aria, then states in state order", () => {
    expect(pre({ group: { state: ["disabled", "hover"], aria: { sort: "ascending" }, data: { side: "top" } } })).toBe("group-data-side=top:group-aria-sort=ascending:group-hover:group-disabled");
  });
  it("a colon in an attribute value would read as two conditions", () => {
    expect(fails({ data: { x: "a:hover" } })).toBe('"data-x=a:hover" holds ":", which reads as two conditions; write the value without a colon');
    expect(fails({ group: { aria: { x: "a:b" } } })).toContain('"group-aria-x=a:b" holds ":"');
  });
  it("state or alias: kebab case of the raw-theme name, several in state order", () => {
    expect(pre({ state: ["focusVisible"] })).toBe("focus-visible");
    expect(pre({ state: ["focus-visible"] })).toBe("focus-visible");
    expect(pre({ state: ["disabled", "hover"] })).toBe("hover:disabled");
    expect(pre({ state: ["checked", "hover", "focusVisible"] })).toBe("hover:focus-visible:checked");
    expect(pre({ state: ["busy", "hover"] })).toBe("hover:busy");
  });
  it("print and dir: print, rtl, ltr; print comes before the direction", () => {
    expect(pre({ print: true })).toBe("print");
    expect(pre({ dir: "rtl" })).toBe("rtl");
    expect(pre({ dir: "ltr" })).toBe("ltr");
    expect(pre({ dir: "rtl", print: true })).toBe("print:rtl");
    expect(pre({ dir: "ltr", print: true })).toBe("print:ltr");
  });
  it("env: reduced-motion, forced-colors, more-contrast, alphabetical", () => {
    expect(pre({ env: ["reduced-motion"] })).toBe("reduced-motion");
    expect(pre({ env: ["reduced-motion", "forced-colors", "more-contrast"] })).toBe("forced-colors:more-contrast:reduced-motion");
  });
});

describe("conditionPrefix: the table's order, several keys of one kind alphabetical", () => {
  const all: UtilityConditions = {
    env: ["reduced-motion"],
    dir: "rtl",
    print: true,
    state: ["disabled", "hover"],
    group: { state: ["focus"] },
    mode: { theme: "dark" },
    aria: { sort: "ascending" },
    data: { side: "top" },
    container: { card: { min: "md" } },
    at: { min: "md" },
  };
  it("every kind in the table's order", () => {
    expect(pre(all)).toBe("md:@card/md:data-side=top:aria-sort=ascending:dark:group-focus:hover:disabled:print:rtl:reduced-motion");
  });
  it("one set in any input order gives one name", () => {
    const reversed = Object.fromEntries(Object.entries(all).reverse()) as UtilityConditions;
    expect(pre(reversed)).toBe(pre(all));
  });
  it("several keys of one kind, alphabetical", () => {
    expect(pre({ container: { sidebar: { min: "md" }, card: { max: "sm" } } })).toBe("@card/max-sm:@sidebar/md");
    expect(pre({ data: { side: "top", align: "start" } })).toBe("data-align=start:data-side=top");
    expect(pre({ aria: { sort: "ascending", current: "page" } })).toBe("aria-current=page:aria-sort=ascending");
    expect(pre({ mode: { theme: "dark", density: "compact" } })).toBe("compact:dark");
  });
  it("a state's member is not folded into the state list: the one-spelling error", () => {
    expect(fails({ state: ["hover"], data: { state: "open" } })).toBe('"data-state=open" is a member of the state open; write "open"');
  });
  it("no condition is the empty string", () => {
    expect(pre({})).toBe("");
  });
  it("names nothing it doesn't know", () => {
    expect(fails({ at: { min: "xl" } })).toBe('"xl" is not a breakpoint; name one of sm, md, lg');
    expect(fails({ container: { panel: { min: "md" } } })).toBe('"panel" is not a container; name one of card, sidebar');
    expect(fails({ container: { sidebar: { min: "sm" } } })).toBe('"sm" is not a size of sidebar; name one of md');
    expect(fails({ mode: { theme: "dim" } })).toBe('"theme=dim" is not a mode value of this theme; name a mode and one of its values');
    expect(fails({ state: ["busyish"] })).toBe('"busyish" is not a state of this theme; name a core state or an alias declared in states');
    expect(fails({ env: ["motion-safe"] })).toBe('"motion-safe" is not an env value; write one of forced-colors, more-contrast, reduced-motion');
    expect(fails({ env: ["motion-reduce"] })).toBe('"motion-reduce" is not an env value; write "reduced-motion"');
    expect(fails({ env: ["contrast-more"] })).toBe('"contrast-more" is not an env value; write "more-contrast"');
  });
  it("without a namespace: the standard breakpoints and the core states", () => {
    expect(conditionPrefix({ at: { min: "2xl" }, state: ["focusWithin"] })).toBe("2xl:focus-within");
  });
});

describe("utilityName with conditions: the plain name, and the escaped selector", () => {
  const named = (conditions: UtilityConditions, o: { prefix?: string; atom?: boolean } = {}) => {
    const r = utilityName({ property: "padding", token: "layout.spacing.md" }, catalogue, TOKENS, { ...o, conditions, namespace: NS });
    if ("error" in r) throw new Error(r.error.problem);
    return r;
  };
  it("prefixes the canonical condition string", () => {
    expect(named({ at: { min: "md" } }).name).toBe("md:p-md");
    expect(named({ state: ["hover"], at: { min: "md" } }).name).toBe("md:hover:p-md");
    expect(named({ container: { card: { max: "md" } } }).name).toBe("@card/max-md:p-md");
    expect(named({ mode: { theme: "dark" } }, { prefix: "df" }).name).toBe("df-dark:p-md");
    expect(named({ state: ["hover"] }, { prefix: "df", atom: true }).name).toBe("df_hover:p-md");
    expect(named({ state: ["hover"] }).conditions).toBe("hover");
    expect(named({ state: ["hover"] }).value).toBe("hover:p-md");
  });
  it("CSS.escape in the selector, the plain name for the manifest", () => {
    const r = named({ at: { min: "md" } });
    expect(r.name).toBe("md:p-md");
    expect(r.selector).toBe(".md\\:p-md");
    expect(named({ container: { card: { min: "md" } } }, { prefix: "df" }).selector).toBe(".df-\\@card\\/md\\:p-md");
    expect(named({ mode: { size: "sm" } }).selector).toBe(".size\\=sm\\:p-md");
    expect(named({ at: { min: "md" } }).name).not.toContain("\\");
    const none = utilityName({ property: "padding", token: "layout.spacing.md" }, catalogue, TOKENS);
    expect(none).toMatchObject({ name: "p-md", selector: ".p-md" });
    expect("conditions" in none).toBe(false);
  });
  it("an unknown condition is the name's error", () => {
    const r = utilityName({ property: "padding", token: "layout.spacing.md" }, catalogue, TOKENS, { conditions: { at: { min: "xxl" } }, namespace: NS });
    expect(r).toEqual({ error: { kind: "unknown-condition", problem: '"xxl" is not a breakpoint', fix: "name one of sm, md, lg" } });
  });
});

describe("cssEscape: CSS.escape without a DOM", () => {
  it("escapes as CSS.escape does", () => {
    expect(cssEscape("md:p-md")).toBe("md\\:p-md");
    expect(cssEscape("@card/md:p-md")).toBe("\\@card\\/md\\:p-md");
    expect(cssEscape("data-state=open:p-md")).toBe("data-state\\=open\\:p-md");
    expect(cssEscape("2xl:p-md")).toBe("\\32 xl\\:p-md");
    expect(cssEscape("-2x")).toBe("-\\32 x");
    expect(cssEscape("-")).toBe("\\-");
    expect(cssEscape("w-1.5")).toBe("w-1\\.5");
    expect(cssEscape("a\u0000b")).toBe("a�b");
    expect(cssEscape("a\u0001b")).toBe("a\\1 b");
    expect(cssEscape("p-mdé")).toBe("p-mdé");
    expect(cssEscape("df_p-md")).toBe("df_p-md");
  });
});

describe("prefixNamespace: from the model's context", () => {
  it("states in state order, members unguarded only, sizes and mode values", async () => {
    const r = await build({
      colors: { surface: { base: "#fff", modes: { theme: { dark: "#000" } } } },
      containers: { card: { sizes: { sm: 320, md: 480 } } },
      states: {
        busy: [{ aria: "busy" }],
        open: { members: [{ data: { state: "open" } }] },
        hover: { guard: { data: "rac" }, members: [{ data: "hovered" }] },
        two: [{ data: { a: "1", b: "2" } }],
      },
    });
    expect(r.model, r.messages.filter((m) => m.level === "error").map((m) => m.problem).join("\n")).toBeDefined();
    const ns = prefixNamespace(r.model!.context);
    expect(ns.containers).toMatchObject({ card: ["sm", "md"] });
    expect(ns.modes!["theme"]).toEqual(expect.arrayContaining(["dark"]));
    expect(ns.members).toMatchObject({ "aria-busy": "busy", "data-state=open": "open", "aria-pressed": "pressed", "aria-checked=mixed": "indeterminate" });
    expect(ns.members!["data-hovered"]).toBeUndefined();
    expect(ns.members!["data-a=1"]).toBeUndefined();
    const st = ns.states!;
    expect(st.indexOf("hover")).toBeLessThan(st.indexOf("open"));
    expect(st.indexOf("open")).toBeLessThan(st.indexOf("disabled"));
  });
});

describe("the shared-namespace errors (every build with utilities)", () => {
  const base = { layout: { spacing: { md: 16 } }, colors: { surface: { base: "#fff", modes: { theme: { dark: "#000" } } }, tint: { base: "#fff", modes: { size: { sm: "#eee", lg: "#ddd" } } } } };
  const PREFIX_CODES = ["name.clash", "condition.one-spelling", "name.reserved", "name.invalid"];
  // any other error (a theme that doesn't build for another reason) fails the test, so an empty list is a successful build
  const errors = async (theme: object, also: string[] = []) => {
    const r = (await build(theme, { prefix: "df" })).messages;
    expect(r.filter((m) => m.level === "error" && !PREFIX_CODES.concat(also).includes(m.code)).map((m) => `${m.code} ${m.path}`)).toEqual([]);
    return r.filter((m) => PREFIX_CODES.includes(m.code));
  };
  it("the base theme builds without an error, so an empty list is a successful build", async () => {
    const r = await build({ ...base, utilities: { colors: { modes: ["size=sm", "dark"] } } }, { prefix: "df" });
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(r.model).toBeDefined();
  });
  it("a bare mode value that is also a breakpoint takes name=value", async () => {
    expect(await errors({ ...base, utilities: { colors: { modes: ["sm"] } } })).toEqual([
      expect.objectContaining({ level: "error", code: "name.clash", path: "utilities.colors.modes[0]", problem: 'the mode value "sm" of size is also the breakpoint "sm", and they share one namespace', fix: 'write "size=sm"' }),
    ]);
    expect(await errors({ ...base, utilities: { colors: { modes: ["size=sm", "dark"] } } })).toEqual([]);
  });
  it("the standard breakpoints count only while none is declared", async () => {
    expect(await errors({ ...base, breakpoints: { tablet: 700 }, utilities: { colors: { modes: ["sm"] } } })).toEqual([]);
    expect((await errors({ ...base, breakpoints: { sm: 600 }, utilities: { colors: { modes: ["sm"] } } })).map((m) => m.fix)).toEqual(['write "size=sm"']);
  });
  it("a bare mode value that is also a core state, or another mode's value", async () => {
    const theme = { ...base, colors: { surface: { base: "#fff", modes: { tone: { hover: "#eee" } } }, a: { base: "#fff", modes: { mood: { calm: "#ddd" } } }, b: { base: "#fff", modes: { feel: { calm: "#ccc" } } } } };
    expect((await errors({ ...theme, utilities: { colors: { modes: ["hover", "calm"] } } }, ["build.mode-value-unknown"])).map((m) => `${m.path}: ${m.problem}; ${m.fix}`)).toEqual([
      'utilities.colors.modes[0]: the mode value "hover" of tone is also the core state "hover", and they share one namespace; write "tone=hover"',
      'utilities.colors.modes[1]: the mode value "calm" of mood is also a value of the mode feel "calm", and they share one namespace; write "mood=calm" or "feel=calm"',
    ]);
  });
  it("an alias equal to a mode value is the context's error (rename the alias)", async () => {
    const r = await errors({ ...base, states: { dark: [{ data: "dark" }] }, utilities: { colors: { modes: ["dark"] } } });
    expect(r.map((m) => m.path)).toContain("states.dark");
  });
  it("a data-/aria- prefix equal to a state's member: write the state's name", async () => {
    const theme = { ...base, states: { open: { members: [{ data: { state: "open" } }] }, busy: [{ aria: "busy" }] } };
    expect((await errors({ ...theme, utilities: { colors: { states: ["data-state=open", "group-aria-busy", "aria-checked=mixed", "data-state=closed", "aria-sort=ascending"] } } })).map((m) => `${m.code} ${m.path}: ${m.problem}; ${m.fix}`)).toEqual([
      'condition.one-spelling utilities.colors.states[0]: "data-state=open" is a member of the state open; write "open"',
      'condition.one-spelling utilities.colors.states[1]: "group-aria-busy" is a member of the state busy; write "group-busy"',
      'condition.one-spelling utilities.colors.states[2]: "aria-checked=mixed" is a member of the state indeterminate; write "indeterminate"',
    ]);
  });
  it("a guarded member is not equal to a bare prefix", async () => {
    const theme = { ...base, states: { hover: { guard: { data: "rac" }, members: [{ data: "hovered" }] } } };
    expect(await errors({ ...theme, utilities: { colors: { states: ["data-hovered"] } } })).toEqual([]);
  });
  it("every fix text is spelled with the raw names, and written back it builds clean", async () => {
    const theme = (modes: string[]) => ({
      layout: base.layout,
      colors: { surface: { base: "#fff", modes: { toneKind: { sm: "#eee" } } }, other: { base: "#fff", modes: { m: { focusVisible: "#ddd" } } } },
      utilities: { colors: { modes } },
    });
    const first = await errors(theme(["sm", "focusVisible"]));
    expect(first.map((m) => m.fix)).toEqual(['write "toneKind=sm"', 'write "m=focusVisible"']);
    expect(await errors(theme(["toneKind=sm", "m=focusVisible"]))).toEqual([]);
  });
  it("the fix of a group- or aria-true spelling error builds back clean", async () => {
    const theme = (states: string[]) => ({ ...base, states: { busy: [{ aria: "busy" }] }, utilities: { colors: { states } } });
    const first = await errors(theme(["group-aria-busy", "aria-busy=true"]));
    expect(first.map((m) => m.fix)).toEqual(['write "group-busy"', 'write "busy"']);
    expect(await errors(theme(["group-busy", "busy"]))).toEqual([]);
  });
  it("aria-x and aria-x=true in one family are one condition spelt twice, group- forms too", async () => {
    const r = await errors({ ...base, utilities: { colors: { states: ["aria-live", "aria-live=true", "group-aria-atomic", "group-aria-atomic=true", "aria-sort=ascending"] } } });
    expect(r.map((m) => `${m.code} ${m.path}: ${m.problem}; ${m.fix}`)).toEqual([
      'condition.one-spelling utilities.colors.states[1]: "aria-live=true" and "aria-live" are one condition; write "aria-live"',
      'condition.one-spelling utilities.colors.states[3]: "group-aria-atomic=true" and "group-aria-atomic" are one condition; write "group-aria-atomic"',
    ]);
  });
  it("a colon in a prefix attribute value is an error", async () => {
    const r = await errors({ ...base, utilities: { colors: { states: ["data-x=a:hover", "group-aria-y=b:c"] } } });
    expect(r.map((m) => `${m.code} ${m.path}`)).toEqual(["name.invalid utilities.colors.states[0]", "name.invalid utilities.colors.states[1]"]);
  });

  describe("a breakpoint, container size, mode name or mode value that reads as a condition prefix", () => {
    const u = { utilities: { colors: { states: ["hover"] } } };
    const hit = async (theme: object) => (await errors({ ...base, ...theme, ...u })).filter((m) => m.code === "name.reserved").map((m) => `${m.path}: ${m.problem}; ${m.fix}`);
    it("breakpoints: max-md, only-md, sm-to-md, group-hover, data-open", async () => {
      expect(await hit({ breakpoints: { "max-md": 600 } })).toEqual(['breakpoints.max-md: the breakpoint "max-md" prints as "max-md", which is also the condition max-<breakpoint>; rename it']);
      expect(await hit({ breakpoints: { "only-md": 600 } })).toEqual(['breakpoints.only-md: the breakpoint "only-md" prints as "only-md", which is also the condition only-<breakpoint>; rename it']);
      expect(await hit({ breakpoints: { "sm-to-md": 600 } })).toEqual(['breakpoints.sm-to-md: the breakpoint "sm-to-md" prints as "sm-to-md", which is also the condition <breakpoint>-to-<breakpoint>; rename it']);
      expect(await hit({ breakpoints: { "group-hover": 600 } })).toEqual(['breakpoints.group-hover: the breakpoint "group-hover" prints as "group-hover", which is also the condition group-<state>; rename it']);
      expect(await hit({ breakpoints: { "data-open": 600 } })).toEqual(['breakpoints.data-open: the breakpoint "data-open" prints as "data-open", which is also the condition data-<attribute>; rename it']);
      expect(await hit({ breakpoints: { "aria-busy": 600 } })).toHaveLength(1);
    });
    it("container sizes", async () => {
      expect(await hit({ containers: { card: { sizes: { "max-md": 400, "sm-to-md": 500, md: 600 } } } })).toEqual([
        'containers.card.sizes.max-md: the container size "max-md" prints as "max-md", which is also the condition max-<breakpoint>; rename it',
        'containers.card.sizes.sm-to-md: the container size "sm-to-md" prints as "sm-to-md", which is also the condition <breakpoint>-to-<breakpoint>; rename it',
      ]);
    });
    it("mode values, listed bare or not", async () => {
      const surface = (v: string) => ({ colors: { surface: { base: "#fff", modes: { tone: { [v]: "#eee" } } } } });
      for (const v of ["max-md", "only-md", "group-hover", "data-open", "dataOpen"]) expect(await hit(surface(v)), v).toHaveLength(1);
      expect((await hit(surface("max-md")))[0]).toMatch(/^modes\.tone\.values\[\d\]: the mode value/);
    });
    it("a mode name", async () => {
      expect(await hit({ colors: { surface: { base: "#fff", modes: { dataDensity: { compact: "#eee" } } } } })).toEqual(['modes.dataDensity: the mode "dataDensity" prints as "data-density", which is also the condition data-<attribute>; rename it']);
    });
    it("ordinary names are fine", async () => {
      expect(await hit({ breakpoints: { tablet: 700, wide: 1200 }, containers: { card: { sizes: { sm: 300, md: 500 } } } })).toEqual([]);
    });
  });
});
