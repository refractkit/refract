// Step 167 (M1.T6.S7): the rules half of the JSON adapter, against step 159 §1 and §6: `rules` per D1-D6, the `registry` (D21), the published JSON Schema, the worked example's golden and the examples corpus.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import type { Core, Rule, ThemeModel } from "@refractkit/core/adapter";
import { golden, validateSchema as validate } from "@theme-registry/theme-fixtures";
import { json } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const schema = JSON.parse(readFileSync("schema/theme.schema.json", "utf8")) as R; // vitest runs in the package root
const EXAMPLES = process.env["REFRACT_EXAMPLES_DIR"] ?? fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url));
// The corpus themes that print no theme.json, by name and the first error: examples that fail in any build (the `integer` and `textTransform` kinds are listed since Q1118, so those examples print).
const SKIPPED: string[] = [
  "brands/08-brands-at-runtime.ts:seeds: build.token-base-missing",
  "build-config/10-figma-first.ts:buttons: ref.unknown-token",
  "build-config/10-figma-first.ts:forms: ref.unknown-token",
  "layout/14-beast-mode.ts:default: build.generator-invalid",
  "typography/13-beast-mode.ts:default: build.generator-invalid",
];
const run = async (theme: R, options: R = {}, config: R = {}) => {
  const r = await build(theme, { prefix: "df", adapters: ["json"], ...config } as never, { adapters: { json }, ...options });
  const files = (r.outputs["json"] ?? {}) as Record<string, string>;
  const doc = (name = "theme.json") => (files[name] === undefined ? undefined : (JSON.parse(files[name]) as R));
  return { r, files, doc: doc(), at: doc, errors: r.messages.filter((m) => m.level === "error") };
};
const example = async (path: string): Promise<R> => ((await import(/* @vite-ignore */ pathToFileURL(join(EXAMPLES, `${path}.ts`)).href)) as R)["default"] as R;
const worked = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
const entriesOf = (owner: R): R[] => (owner["kind"] === "component" ? Object.values<R[]>(owner["parts"]).flat() : owner["rules"]);
const allEntries = (doc: R): R[] => Object.values<R>(doc["rules"]).flatMap(entriesOf);
const decls = (doc: R): R[] => allEntries(doc).flatMap((e) => e["declarations"] as R[]);

/** Core and the model as an adapter sees them, to compare `rules` with `compose(model)` (the conformance form, A0010.10). */
const modelOf = async (theme: R): Promise<{ model: ThemeModel; core: Core }> => {
  let got: { model: ThemeModel; core: Core } | undefined;
  const probe = defineAdapter({ name: "json", capabilities: { kinds: FIRST_PARTY_KINDS, cascade: "tokens" }, print: (model, core) => ((got = { model, core }), []) });
  await build(theme, { prefix: "df", adapters: ["json"] } as never, { adapters: { json: probe } });
  return got!;
};

describe("the schema and the golden", () => {
  it("the worked example prints as the golden, and the golden validates against the published schema", async () => {
    const { files, errors } = await run(await worked());
    expect(errors).toEqual([]);
    const gold = readFileSync(golden("expected", "json-rules", "theme.json"), "utf8");
    expect(files["theme.json"]).toBe(gold);
    expect(validate(schema, JSON.parse(gold))).toEqual([]);
  });

  it("the schema rejects what the shapes forbid (the hand check is not vacuous)", () => {
    const good = JSON.parse(readFileSync(golden("expected", "json-rules", "theme.json"), "utf8")) as R;
    const bad = structuredClone(good);
    bad["rules"]["components.button"]["parts"]["root"][0]["class"] = "df-button";
    expect(validate(schema, bad).length).toBeGreaterThan(0);
    const worse = structuredClone(good);
    worse["rules"]["components.button"]["parts"]["root"][0]["band"] = "middle";
    expect(validate(schema, worse).length).toBeGreaterThan(0);
    const noVersion = structuredClone(good);
    delete noVersion["version"];
    expect(validate(schema, noVersion).length).toBeGreaterThan(0);
  });

  it("the token half is the token golden's, byte for byte once parsed (the token adapter's output is unchanged)", async () => {
    const { doc } = await run(await worked());
    const tokens = JSON.parse(readFileSync(golden("expected", "json-tokens", "theme.json"), "utf8")) as R;
    expect({ version: doc!["version"], rootSize: doc!["rootSize"], modes: doc!["modes"], tokens: doc!["tokens"] }).toEqual(tokens);
    expect(Object.keys(doc!)).toEqual(["version", "rootSize", "modes", "registry", "tokens", "rules"]);
  });
});

describe("rules (D1-D6)", () => {
  it("D1: keyed by owner path, component parts under parts.<part>, other owners a flat list, every list in `order`", async () => {
    const { doc } = await run(await worked());
    const button = doc!["rules"]["components.button"];
    expect(button.kind).toBe("component");
    expect(Object.keys(button.parts)).toEqual(["root", "icon", "label"].filter((p) => p in button.parts));
    expect(Object.keys(button.parts)).toContain("root");
    expect(doc!["rules"]["typography.mixins.control"]).toMatchObject({ kind: "mixin" });
    expect(Array.isArray(doc!["rules"]["typography.mixins.control"].rules)).toBe(true);
    for (const e of Object.values<R>(doc!["rules"])) {
      const lists = e["kind"] === "component" ? Object.values<R[]>(e["parts"]) : [e["rules"] as R[]];
      for (const l of lists) expect(l.map((x) => x["order"])).toEqual([...l.map((x) => x["order"])].sort((a, b) => a - b));
    }
  });

  it("D2/D3: `rules` are core's compose, owner by owner (the conformance form); `key` is the C13 string, rebuilt from the published registry", async () => {
    const theme = await worked();
    const { doc } = await run(theme);
    const { model, core } = await modelOf(theme);
    const composed = core.compose(model);
    const byOwner = new Map<string, Rule[]>();
    for (const r of composed) byOwner.set(r.owner.path, [...(byOwner.get(r.owner.path) ?? []), r]);
    expect(Object.keys(doc!["rules"])).toEqual([...byOwner.keys()]);
    for (const [path, list] of byOwner) {
      const printed = doc!["rules"][path] as R;
      const owner = list[0]!.owner;
      expect(printed["kind"]).toBe(owner.kind === "part" ? "component" : owner.kind);
      expect(printed["responsive"]).toEqual(owner.responsive?.length ? [...owner.responsive] : undefined);
      expect(printed["name"]).toBe(owner.name);
      const parts = owner.kind === "part" ? [...new Set(list.map((r) => r.part!))] : [""];
      if (owner.kind === "part") expect(Object.keys(printed["parts"])).toEqual(parts);
      for (const part of parts) {
        const rules = list.filter((r) => (r.part ?? "") === part);
        const sorted = rules.map((r, i) => [r, i] as const).sort(([a, i], [b, j]) => a.order - b.order || i - j).map(([r]) => r);
        const got = (owner.kind === "part" ? printed["parts"][part] : printed["rules"]) as R[];
        expect(got.length, `${path}/${part}`).toBe(sorted.length);
        sorted.forEach((r, i) => {
          const e = got[i]!;
          const c = core.conditionOf(model, r);
          expect([e["source"], e["band"], e["order"]]).toEqual([r.source, r.band, r.order]);
          expect(e["use"]).toEqual(r.use === undefined || r.use.length === 0 ? undefined : r.use);
          expect(e["sets"]).toEqual(r.sets);
          expect(e["read"]).toEqual(r.read);
          expect(e["condition"]).toEqual(c.condition);
          expect(e["negatesDisabled"]).toBe(c.negatesDisabled ? true : undefined);
          expect("tier" in e).toBe(false);
          const vs = r.varying ?? [];
          const want: { property: string; source?: string; varying?: boolean }[] = [];
          r.declarations.forEach((d, k) => {
            for (const v of vs) if (v.at === k) want.push({ property: v.property, varying: true });
            want.push({ property: d.property, source: d.source });
          });
          for (const v of vs) if (v.at >= r.declarations.length) want.push({ property: v.property, varying: true });
          expect(e["declarations"].length).toBe(want.length);
          want.forEach((w, k) => {
            const p = e["declarations"][k] as R;
            expect(p["property"]).toBe(w.property.startsWith("--") ? w.property : core.camel(w.property));
            expect("modes" in p, `${r.source} ${w.property}`).toBe(w.varying === true);
            if (w.source !== undefined) expect(p["source"]).toBe(w.source);
            if (w.varying !== true) expect(p["value"]).not.toBeUndefined();
          });
        });
      }
    }
    // the key is core's conditionOf(...).key (one function, no copy here), in the manifest's spelling
    for (const r of composed) {
      const e = entriesOf(doc!["rules"][r.owner.path]).find((x) => x["source"] === r.source && x["order"] === r.order)!;
      expect(e["key"], r.source).toBe(core.conditionOf(model, r).key);
    }
    const keys = entriesOf(doc!["rules"]["components.button"]).map((e) => e["key"]);
    expect(keys).toEqual(expect.arrayContaining(["base", "hover", "kind=soft:hover", "focus-visible", "within(root/hover)", "reduced-motion", "disabled"]));
  });

  it.skipIf(!existsSync(EXAMPLES))("D2: a mixin's declarations are folded into the part, each keeping its own source; `use` is provenance", async () => {
    const { doc, errors } = await run(await example("components/08-use-mixins"));
    expect(errors).toEqual([]);
    const sources = decls(doc!).map((d) => d["source"] as string);
    expect(sources.some((s) => s.includes(".mixins."))).toBe(true);
    const used = allEntries(doc!).filter((e) => e["use"] !== undefined);
    expect(used.length).toBeGreaterThan(0);
    expect(Object.values<R>(doc!["rules"]).filter((o) => o["kind"] === "mixin").length).toBeGreaterThan(0); // mixins are still their own owners
  });

  it.skipIf(!existsSync(EXAMPLES))("D2: component-level mixins (10) keep provenance too", async () => {
    const { doc, errors } = await run(await example("components/10-component-mixins"));
    expect(errors).toEqual([]);
    expect(allEntries(doc!).some((e) => e["use"] !== undefined)).toBe(true);
    expect(validate(schema, doc!)).toEqual([]);
  });

  it.skipIf(!existsSync(EXAMPLES))("D4: a declaration value is token notation: { ref }, { local }, { css } for opaque CSS text, a bare keyword", async () => {
    const { doc, errors } = await run(await example("components/09-vars-and-sets"));
    expect(errors).toEqual([]);
    const values = decls(doc!).map((d) => d["value"]);
    expect(values.some((v) => v !== null && typeof v === "object" && "local" in v)).toBe(true);
    expect(values.some((v) => v !== null && typeof v === "object" && "ref" in v)).toBe(true);
    const sets = allEntries(doc!).filter((e) => e["sets"] !== undefined);
    expect(sets.length).toBeGreaterThan(0);
    const css = await run({ format: 2, layout: { spacing: 4 }, components: { box: { css: { width: "calc(100% - 8px)", display: "block" } } } });
    expect(css.errors).toEqual([]);
    const width = decls(css.doc!).find((d) => d["property"] === "width")!;
    expect(width["value"]).toEqual({ css: "calc(100% - 8px)" });
    expect(decls(css.doc!).find((d) => d["property"] === "display")!["value"]).toBe("block");
  });

  it.skipIf(!existsSync(EXAMPLES))("D6: `tier` is dropped; band, order, read, negatesDisabled stay", async () => {
    const { doc } = await run(await example("components/15-relations"));
    expect(allEntries(doc!).every((e) => !("tier" in e))).toBe(true);
    expect(allEntries(doc!).some((e) => e["read"] !== undefined)).toBe(true);
    const states = await run(await example("components/02-state-keys"));
    expect(allEntries(states.doc!).some((e) => e["negatesDisabled"] === true)).toBe(true);
    // the disabled negation the build added is not in the condition: it is `negatesDisabled`
    expect(JSON.stringify(allEntries(states.doc!).map((e) => e["condition"]))).not.toContain('"not"');
  });

  it.skipIf(!existsSync(EXAMPLES))("no class string, selector or attribute anywhere in `rules`: only the fixed keys, and no string that spells one", async () => {
    const entryKeys = new Set(["key", "condition", "band", "order", "use", "sets", "negatesDisabled", "read", "declarations", "source"]);
    for (const theme of [await worked(), await example("components/17-instance-parts"), await example("components/16-pseudo-elements")]) {
      const { doc } = await run(theme);
      for (const e of allEntries(doc!)) for (const k of Object.keys(e)) expect(entryKeys.has(k), k).toBe(true);
      const strings: string[] = [];
      const walk = (x: unknown, key?: string): void => {
        if (Array.isArray(x)) x.forEach((v) => walk(v, key));
        else if (x !== null && typeof x === "object") for (const [k, v] of Object.entries(x)) walk(v, k);
        else if (typeof x === "string" && key !== "source" && key !== "property") strings.push(x);
      };
      walk(doc!["rules"]);
      expect(strings.filter((s) => /^\.[\w-]|^\[(data|aria)-|(^|[\s"'(])df-[a-z]/.test(s))).toEqual([]);
    }
  });
});

describe("owners", () => {
  it.skipIf(!existsSync(EXAMPLES))("instance parts: printed under parts.<part> and listed in the owner's `instances`; the owner's kind is component", async () => {
    const { doc, errors } = await run(await example("components/17-instance-parts"));
    expect(errors).toEqual([]);
    const rail = doc!["rules"]["components.rail"];
    expect(rail.kind).toBe("component");
    expect(rail.instances).toEqual({ itemFilled: "button", itemHidden: "button" });
    expect(Object.keys(rail.parts)).toEqual(expect.arrayContaining(["root", "itemFilled", "itemHidden"]));
    expect(doc!["rules"]["components.button"].instances).toBeUndefined();
  });

  it.skipIf(!existsSync(EXAMPLES))("pseudo-element rules carry the pseudo in the condition and key", async () => {
    const { doc } = await run(await example("components/16-pseudo-elements"));
    const pseudo = allEntries(doc!).filter((e) => e["condition"]["pseudo"] !== undefined);
    expect(pseudo.length).toBeGreaterThan(0);
    expect(pseudo.every((e) => (e["key"] as string).includes("::"))).toBe(true);
  });

  it.skipIf(!existsSync(EXAMPLES))("global owners: a global element's `name` (its axes' attribute)", async () => {
    for (const f of ["globals/06-elements-use-mixins", "globals/08-axes"]) {
      const { doc, errors } = await run(await example(f));
      expect(errors, f).toEqual([]);
      const globals = Object.values<R>(doc!["rules"]).filter((o) => o["kind"] === "global");
      expect(globals.length, f).toBeGreaterThan(0);
    }
    const { doc } = await run(await example("globals/08-axes"));
    expect(Object.values<R>(doc!["rules"]).some((o) => o["kind"] === "global" && typeof o["name"] === "string")).toBe(true);
  });

  it.skipIf(!existsSync(EXAMPLES))("structural owners, with `responsive` where a span or an offset selects by its own attribute", async () => {
    for (const f of ["layout/11-columns", "layout/12-stacks-and-grids"]) {
      const { doc, errors } = await run(await example(f));
      expect(errors, f).toEqual([]);
      expect(Object.values<R>(doc!["rules"]).some((o) => o["kind"] === "structural"), f).toBe(true);
    }
    const { doc } = await run(await example("layout/11-columns"));
    expect(Object.values<R>(doc!["rules"]).some((o) => o["kind"] === "structural" && Array.isArray(o["responsive"]) && o["responsive"].length > 0)).toBe(true);
  });
});

describe("mode-varying declarations (D5)", () => {
  const varyingOf = (doc: R): R[] => decls(doc).filter((d) => "modes" in d);

  it.skipIf(!existsSync(EXAMPLES))("the full product of the modes, first mode slowest, each cell self-describing", async () => {
    const { doc, errors } = await run(await example("components/13-modes-and-env"));
    expect(errors).toEqual([]);
    const v = varyingOf(doc!);
    expect(v.length).toBeGreaterThan(0);
    for (const d of v) {
      const info = doc!["modes"] as R;
      const sizes = (d["modes"] as string[]).map((m) => info[m].values.length);
      expect(d["values"].length).toBe(sizes.reduce((a, b) => a * b, 1));
      expect(new Set(d["values"].map((c: R) => JSON.stringify(c["modes"]))).size).toBe(d["values"].length);
    }
  });

  it.skipIf(!existsSync(EXAMPLES))("a combination the part does not write prints { modes, set: false }; the top level equals the cell at every mode's default", async () => {
    const { doc } = await run(await example("components/13-modes-and-env"));
    const unset = varyingOf(doc!).filter((d) => (d["values"] as R[]).some((c) => c["set"] === false));
    expect(unset.length).toBeGreaterThan(0);
    for (const d of varyingOf(doc!)) {
      const at = Object.fromEntries((d["modes"] as string[]).map((m) => [m, doc!["modes"][m].default]));
      const cell = (d["values"] as R[]).find((c) => JSON.stringify(c["modes"]) === JSON.stringify(at))!;
      if (cell["set"] === false) expect([d["set"], d["value"]]).toEqual([false, undefined]);
      else expect([d["value"], d["set"]]).toEqual([cell["value"], undefined]);
    }
  });

  it.skipIf(!existsSync(EXAMPLES))("modes/09-sets and the extras golden's padding-block under mode.density=compact", async () => {
    const sets = await run(await example("modes/09-sets"));
    expect(sets.errors).toEqual([]);
    expect(validate(schema, sets.doc!)).toEqual([]);
    const extras = (await import(pathToFileURL(golden("extras", "theme", "extras.ts")).href)).default as R;
    const { doc, errors } = await run(extras);
    expect(errors).toEqual([]);
    const header = decls(doc!).filter((d) => d["property"] === "paddingBlock" && "modes" in d);
    expect(header.length).toBeGreaterThan(0);
    const d = header.find((x) => (x["modes"] as string[]).includes("density"))!;
    expect(d["values"].map((c: R) => c["modes"])).toEqual(expect.arrayContaining([{ density: "compact" }, { density: "comfortable" }].filter((c) => d["values"].some((v: R) => v["modes"]["density"] === c.density))));
    expect(d["values"].find((c: R) => c["modes"]["density"] === "compact")["value"]).toBeDefined();
  });

  it.skipIf(!existsSync(EXAMPLES))("a varying declaration prints at its place among the declarations", async () => {
    const theme = await example("components/13-modes-and-env");
    const { doc } = await run(theme);
    const { model, core } = await modelOf(theme);
    for (const r of core.compose(model).filter((x) => (x.varying?.length ?? 0) > 0)) {
      const printed = entriesOf(doc!["rules"][r.owner.path]).find((e) => e["source"] === r.source && e["order"] === r.order)!;
      const names = (printed["declarations"] as R[]).map((d) => d["property"]);
      for (const v of r.varying!) expect(names.indexOf(v.property), v.property).toBe(v.at + r.varying!.filter((w) => w.at < v.at || (w.at === v.at && r.varying!.indexOf(w) < r.varying!.indexOf(v))).length);
    }
  });
});

describe("registry (D21)", () => {
  it("modes live at the top level; the registry holds breakpoints, containers, states and axes", async () => {
    const extras = (await import(pathToFileURL(golden("extras", "theme", "extras.ts")).href)).default as R;
    const { doc, errors } = await run(extras);
    expect(errors).toEqual([]);
    const reg = doc!["registry"];
    expect(Object.keys(reg)).toEqual(["queryUnit", "breakpoints", "containers", "states", "axes"]);
    expect(reg.breakpoints.length).toBeGreaterThan(0);
    expect(reg.breakpoints[0]).toMatchObject({ name: expect.any(String), min: { value: expect.any(Number), unit: expect.any(String) }, px: expect.any(Number) });
    expect(reg.containers.length).toBeGreaterThan(0);
    expect(reg.containers[0]).toMatchObject({ type: expect.stringMatching(/size/), sizes: expect.any(Object) });
    expect(reg.states.map((s: R) => s["name"])).toEqual(expect.arrayContaining(["hover", "focusVisible", "disabled"]));
    expect(Object.keys(reg.axes).length).toBeGreaterThan(0);
    expect(validate(schema, doc!)).toEqual([]);
  });

  it.skipIf(!existsSync(EXAMPLES))("a state's added members, `guard` and `native` are printed as the model holds them", async () => {
    const { doc, errors } = await run(await example("states/01-core-states"));
    expect(errors).toEqual([]);
    expect(doc!["registry"]["states"].every((s: R) => typeof s["band"] === "string")).toBe(true);
    const dir = join(EXAMPLES, "states");
    const withMembers = [];
    for (const f of readdirSync(dir).filter((n) => /^\d\d-.*\.ts$/.test(n))) {
      const mod = (await import(/* @vite-ignore */ pathToFileURL(join(dir, f)).href)) as R;
      if (mod["default"] === undefined || typeof mod["default"] !== "object" || !("states" in mod["default"])) continue;
      const r = await run(mod["default"]);
      if (r.doc === undefined) continue;
      expect(validate(schema, r.doc), f).toEqual([]);
      if ((r.doc["registry"]["states"] as R[]).some((s) => s["members"] !== undefined)) withMembers.push(f);
    }
    expect(withMembers.length).toBeGreaterThan(0);
  });
});

describe("states rebuilt from theme.json alone (Q956)", () => {
  const q = (v: string): string => `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  const attr = (name: string, v?: string): string => (v === undefined ? `[${name}]` : `[${name}=${q(v)}]`);
  const memberSel = (m: R): string => {
    const names = (x: unknown, prefix: string, bare?: string): string => (typeof x === "string" ? attr(prefix + x, bare) : Array.isArray(x) ? x.map((n) => attr(prefix + n, bare)).join("") : Object.entries(x as R).map(([n, v]) => attr(prefix + n, (v as string | undefined) ?? bare)).join(""));
    return m["aria"] !== undefined ? names(m["aria"], "aria-", "true") : m["data"] !== undefined ? names(m["data"], "data-") : `.${m["class"]}`;
  };
  /** A state's selectors from the registry only: its core selectors, then its members (a `state` member expands to that state's). */
  const alts = (reg: R[], name: string, seen: string[] = []): string[] => {
    const info = reg.find((x) => x["name"] === name)!;
    if (seen.includes(name)) throw new Error(`${name} refers to itself`);
    return [...(info["selectors"] ?? []), ...((info["members"] ?? []) as R[]).flatMap((m) => (m["state"] !== undefined ? alts(reg, m["state"], [...seen, name]) : [memberSel(m)]))];
  };

  it("the golden button's state selectors are the golden CSS's, built from the registry and the rule's flags", async () => {
    const { doc } = await run(await worked());
    const reg = doc!["registry"]["states"] as R[];
    const css = readFileSync(golden("expected", "full", "theme.css"), "utf8");
    const negate = `:not(${alts(reg, "disabled").join(", ")})`;
    expect(alts(reg, "pressed")).toEqual(['[aria-pressed="true"]']);
    expect(alts(reg, "disabled")).toEqual([":disabled", "[disabled]", '[aria-disabled="true"]']);
    let seen = 0;
    for (const e of doc!["rules"]["components.button"]["parts"]["root"] as R[]) {
      const st = e["condition"]["state"] as R | undefined;
      if (st?.["all"]?.length !== 1 || Object.keys(e["condition"]).length !== 1) continue;
      const a = alts(reg, st["all"][0]);
      const sel = a.map((x) => x + (e["negatesDisabled"] === true ? negate : "")).join(", ");
      expect(css, e["key"]).toContain(`.df-button:where(${sel})`);
      seen++;
    }
    expect(seen).toBeGreaterThanOrEqual(5); // hover, focusVisible, active, pressed, disabled
  });

  it("a theme's own state: its members print beside the core ones, an alias expands", async () => {
    const { doc, errors } = await run({ format: 2, colors: { a: "#111111" }, states: { engaged: [{ state: "hover" }, { data: "engaged" }] }, components: { chip: { element: "button", css: { color: "#111111" } } } });
    expect(errors).toEqual([]);
    const reg = doc!["registry"]["states"] as R[];
    expect(alts(reg, "engaged")).toEqual([":hover", "[data-engaged]"]);
    expect(reg.find((x) => x["name"] === "hover")!["selectors"]).toEqual([":hover"]);
    expect(reg.find((x) => x["name"] === "engaged")!["selectors"]).toBeUndefined();
  });
});

describe("one negatesDisabled flag (Q957)", () => {
  const chip = (when: R[]): R => ({ format: 2, colors: { a: "#111111" }, components: { chip: { element: "button", css: { color: "#111111" }, states: { disabled: { css: { opacity: 0.5 } } }, when } } });
  const flagOf = (doc: R, source: string): unknown => allEntries(doc).find((e) => e["source"] === source)!["negatesDisabled"];

  it("an `any` list holding hover and an `all` list holding hover both carry it; one without a pointer state does not", async () => {
    const { doc, errors } = await run(chip([
      { if: { state: { any: ["hover", "checked"] } }, css: { background: "#222222" } },
      { if: { state: ["hover", "checked"] }, css: { background: "#333333" } },
      { if: { state: ["checked"] }, css: { background: "#444444" } },
    ]));
    expect(errors).toEqual([]);
    expect(flagOf(doc!, "components.chip.when[0]")).toBe(true);
    expect(flagOf(doc!, "components.chip.when[1]")).toBe(true);
    expect(flagOf(doc!, "components.chip.when[2]")).toBeUndefined();
    // the flag holds with and without the build's negation on the condition: the printed condition never holds `not`
    expect(JSON.stringify(allEntries(doc!).map((e) => e["condition"]))).not.toContain('"not"');
  });

  it("without a disabled entry the part negates nothing", async () => {
    const t = chip([{ if: { state: ["hover"] }, css: { background: "#222222" } }]);
    delete (t["components"] as R)["chip"]["states"];
    const { doc } = await run(t);
    expect(flagOf(doc!, "components.chip.when[0]")).toBeUndefined();
  });
});

describe("what the published schema refuses (the reviewer's mutations)", () => {
  const gold = (): R => JSON.parse(readFileSync(golden("expected", "json-rules", "theme.json"), "utf8")) as R;
  const root = (d: R): R[] => d["rules"]["components.button"]["parts"]["root"];
  const refused: Record<string, (d: R) => void> = {
    "a varying declaration with value and set": (d) => { root(d)[0]!["declarations"][0] = { property: "a", modes: ["theme"], value: 1, set: false, values: [{ modes: { theme: "light" }, value: 1 }], source: "s" }; },
    "a varying cell with value and set": (d) => { root(d)[0]!["declarations"][0] = { property: "a", modes: ["theme"], value: 1, values: [{ modes: { theme: "light" }, value: 1, set: false }], source: "s" }; },
    "a varying declaration with neither": (d) => { root(d)[0]!["declarations"][0] = { property: "a", modes: ["theme"], values: [{ modes: { theme: "light" } }], source: "s" }; },
    "a disabled negation inside a condition": (d) => { root(d)[0]!["condition"] = { state: { not: ["disabled"] } }; },
    "an unknown condition member": (d) => { root(d)[0]!["condition"] = { state: { all: ["hover"], bogus: 1 } }; },
    "a non-integer order": (d) => { root(d)[0]!["order"] = 1.5; },
    "a null value": (d) => { root(d)[0]!["declarations"][0].value = null; },
    "an unknown tagged value": (d) => { root(d)[0]!["declarations"][0].value = { selector: ".x" }; },
    "rules on a component": (d) => { d["rules"]["components.button"].rules = []; },
    "a wrong owner kind": (d) => { d["rules"]["components.button"].kind = "part"; },
    "sets with false": (d) => { root(d)[0]!["sets"] = { a: false }; },
    "an island file with a registry": (d) => { d["route"] = "island"; d["name"] = "x"; d["depth"] = 1; },
    "a theme file with rules and no registry": (d) => { delete d["registry"]; },
    "a chain read without depth": (d) => { d["rules"]["components.button"]["parts"]["icon"][1].read = { form: "chain", excludeDisabled: false }; },
    "negatesDisabled false": (d) => { root(d)[0]!["negatesDisabled"] = false; },
    "a token with an extra key": (d) => { d["tokens"][Object.keys(d["tokens"])[0]!].class = "x"; },
    "an island depth of 0": (d) => { d["route"] = "island"; d["name"] = "x"; d["depth"] = 0; delete d["rules"]; delete d["registry"]; },
    "an unknown query unit": (d) => { d["registry"].queryUnit = "pt"; },
  };
  it.each(Object.keys(refused))("rejects %s", (name) => {
    const d = gold();
    refused[name]!(d);
    expect(validate(schema, d).length).toBeGreaterThan(0);
  });

  it("names the field when a union fails, not only the union", () => {
    const d = gold();
    root(d)[0]!["order"] = 1.5;
    expect(validate(schema, d).join("\n")).toMatch(/order/);
  });

  it("accepts the island file the adapter prints", async () => {
    const blue = (await import(pathToFileURL(golden("theme", "brand-blue.ts")).href)).default as R;
    const w = await worked();
    const { files } = await run(w, { theme: "diffract" }, { themes: [{ name: "diffract", theme: w }, { name: "blue", theme: blue, route: "island" }] });
    expect(validate(schema, JSON.parse(files["scopes/blue.json"]!))).toEqual([]);
  });

  it("has an id with a version and no unowned domain", () => {
    expect(schema["$id"]).toBe("theme.v1.schema.json");
  });
});

describe("the lows", () => {
  it.skipIf(!existsSync(EXAMPLES))("structural rules print camelCase properties like every owner", async () => {
    const { doc } = await run(await example("layout/11-columns"));
    const props = Object.values<R>(doc!["rules"]).filter((o) => o["kind"] === "structural").flatMap((o) => (o["rules"] as R[]).flatMap((e) => (e["declarations"] as R[]).map((d) => d["property"] as string)));
    expect(props.length).toBeGreaterThan(0);
    expect(props.filter((p) => /-/.test(p) && !p.startsWith("--"))).toEqual([]);
    expect(props).toContain("gridTemplateColumns");
  });

  it.skipIf(!existsSync(EXAMPLES))("axis values print as strings in the registry, as they do in conditions", async () => {
    const { doc } = await run(await example("components/04-an-axis"));
    for (const axes of Object.values<R>(doc!["registry"]["axes"])) for (const a of Object.values<R>(axes)) { expect((a["values"] as unknown[]).every((v) => typeof v === "string")).toBe(true); if (a["default"] !== undefined) expect(typeof a["default"]).toBe("string"); }
    const onOff = await run(await example("components/17-instance-parts"));
    expect(onOff.doc!["registry"]["axes"]["components.rail"]["collapsed"]["values"]).toEqual(["true"]);
  });

  it.skipIf(!existsSync(EXAMPLES))("`instances` lists every instance part, with or without rules", async () => {
    const { doc } = await run(await example("components/17-instance-parts"));
    const { model } = await modelOf(await example("components/17-instance-parts"));
    for (const [k, child] of Object.entries(model.context.instances ?? {})) {
      const [comp, part] = k.split(".");
      expect(doc!["rules"][`components.${comp}`]["instances"][part!], k).toBe(child);
    }
  });
});

describe("islands (D7) and a JSON-only build", () => {
  it("the file of an island that changes only tokens carries neither registry nor rules", async () => {
    const blue = (await import(pathToFileURL(golden("theme", "brand-blue.ts")).href)).default as R;
    const w = await worked();
    const { files, errors } = await run(w, { theme: "diffract" }, { themes: [{ name: "diffract", theme: w }, { name: "blue", theme: blue, route: "island" }] });
    expect(errors).toEqual([]);
    const island = JSON.parse(files["scopes/blue.json"]!) as R;
    expect(island["rules"]).toBeUndefined();
    expect(island["registry"]).toBeUndefined();
    expect(validate(schema, island)).toEqual([]);
    expect(validate(schema, JSON.parse(files["theme.json"]!))).toEqual([]);
  });

  it("an island's changed rules are in its file, in the theme's shape: read after the theme's rules of the same band they give the child's own values", async () => {
    const parent = { format: 2, colors: { ink: "#111111", brand: "#2255aa" }, components: {
      button: { css: { background: { ref: "colors.brand" }, padding: 4 }, states: { hover: { css: { background: "#333333" } } }, axes: { kind: { soft: { css: { background: "#eeeeee" } }, loud: { css: { color: "#010101" } } } } },
      rail: { parts: { item: { instance: "button", css: { background: "#444444" } } } },
    } };
    const child = { format: 2, extends: parent, components: { button: { css: { background: "#990000" } } } };
    const own = JSON.parse((await run(child)).files["theme.json"]!) as R;
    const { files, errors, r } = await run(parent, { theme: "main" }, { themes: [{ name: "main", theme: parent }, { name: "acme", theme: child, route: "island" }] }) as R;
    expect(errors).toEqual([]);
    expect(Object.keys(files).sort()).toEqual(["scopes/acme.json", "theme.json"]);
    const [theme, island] = ["theme.json", "scopes/acme.json"].map((f) => JSON.parse(files[f]) as R) as [R, R];
    expect(validate(schema, island)).toEqual([]);
    expect(Object.keys(island)).toEqual(["version", "route", "name", "depth", "rootSize", "modes", "tokens", "rules"]);
    expect(island["tokens"]).toEqual({});
    // the changed base value, and the theme's own rules of the band that must win over it again
    expect(island["rules"]["components.button"].parts.root.map((x: R) => x["key"])).toEqual(["base", "kind=soft"]);
    expect(island["rules"]["components.rail"].parts.item.map((x: R) => x["key"])).toEqual(["base"]);
    const bands = ["base", "interactive", "selected", "invalid-disabled"];
    const holds = (x: R, state: string, kind: string): boolean => (x["condition"].axis?.kind ?? kind) === kind && (x["condition"].state === undefined || state === "hover");
    /** The background of an element with these parts' classes, by the page's cascade rule. */
    const background = (sheets: R[], on: [string, string][], state: string, kind: string): unknown => {
      let won: unknown;
      for (const band of bands) for (const d of sheets) for (const [owner, part] of on)
        for (const x of d["rules"][owner]?.parts[part] ?? []) if (x["band"] === band && holds(x, state, kind)) for (const y of x["declarations"]) if (y["property"] === "background") won = y["value"];
      return won;
    };
    for (const on of [[["components.button", "root"]], [["components.button", "root"], ["components.rail", "item"]]] as [string, string][][])
      for (const state of ["", "hover"]) for (const kind of ["", "soft", "loud"]) expect(background([theme, island], on, state, kind), `${on.length} ${state} ${kind}`).toEqual(background([own], on, state, kind));
    void r;
  });

  it("a JSON-only build prints the data files and nothing of the class side", async () => {
    const { files, errors } = await run(await worked());
    expect(errors).toEqual([]);
    expect(Object.keys(files)).toEqual(["theme.json"]);
    // no class string: the prefixed names are the manifest's, and the manifest is the package writer's (T6.S8)
    expect(files["theme.json"]).not.toMatch(/"df-[a-z]/);
  });
});

describe("the corpus: every example and golden theme", () => {
  const sources = [golden("theme", "theme.ts"), golden("extras", "theme", "extras.ts"), golden("structures", "theme", "structures.ts"), golden("harmony", "theme", "harmony.ts")].concat(
    (() => {
      try {
        return readdirSync(EXAMPLES, { withFileTypes: true }).filter((d) => d.isDirectory() && !["check", "node_modules"].includes(d.name)).flatMap((d) => readdirSync(join(EXAMPLES, d.name)).filter((f) => /^\d\d.*\.ts$/.test(f)).map((f) => join(EXAMPLES, d.name, f)));
      } catch {
        return [] as string[];
      }
    })(),
  );
  it("validates against the schema, with no undefined value dropped and `key` always a string", async () => {
    let checked = 0;
    const skipped: string[] = [];
    const short = (f: string): string => f.split("/").slice(-2).join("/");
    for (const file of sources) {
      let mod: R;
      try {
        mod = (await import(/* @vite-ignore */ pathToFileURL(file).href)) as R;
      } catch {
        skipped.push(`${short(file)}: does not load`); // a file that does not load alone is not a theme of this corpus
        continue;
      }
      for (const [name, t] of Object.entries<R>(mod)) {
        if (t === null || typeof t !== "object" || Array.isArray(t) || !("components" in t || "colors" in t || "layout" in t || "typography" in t)) continue;
        if (/config|packageJson/i.test(name)) continue;
        const { files, errors, r } = await run(t);
        if (errors.length > 0 || files["theme.json"] === undefined) {
          skipped.push(`${short(file)}:${name}: ${errors[0]?.code ?? "no file"}`); // a build that fails prints no file
          continue;
        }
        const doc = JSON.parse(files["theme.json"]) as R;
        const problems = validate(schema, doc);
        expect(problems, `${file} ${name}`).toEqual([]);
        expect(JSON.stringify(doc).includes("undefined"), file).toBe(false);
        expect(r.messages.some((m) => m.code === "adapter.failed"), file).toBe(false);
        checked++;
      }
    }
    expect(skipped.sort()).toEqual(existsSync(EXAMPLES) ? SKIPPED : []);
    expect(checked).toBeGreaterThan(sources.length / 2);
  });
}, 60_000); // the whole corpus is built: 3 s alone, past the default 5 s on a busy machine

// Not a test: run with UPDATE_GOLDEN=1 to write the golden from the printer (then check it by hand against step 159 §1).
if (process.env["UPDATE_GOLDEN"] === "1")
  it("writes the golden", async () => {
    const { files } = await run(await worked());
    const path = golden("expected", "json-rules", "theme.json");
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, files["theme.json"]!);
  });
