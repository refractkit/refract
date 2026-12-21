// M1.T6.S11 (step 171): `_runtime.js`, the runtime the helper modules share (ADR 0005 decisions 4 and 5). The css instance (the class side's writer, Q261) prints it, byte for byte the golden's (Q976, three golden folders);
// `createHelpers(manifest)` is checked against the golden component modules, `scope`, and on/off, instance, responsive and camelCase cases (the review's H1, H2, M1, M2, M5, Q978).
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { golden } from "@theme-registry/theme-fixtures";
import { defineAdapter } from "@theme-registry/refract/adapter";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)) as R;
const gold = (...p: string[]): R => JSON.parse(readFileSync(golden(...p), "utf8")) as R;

const worked = async (adapters: (R | string)[]) => {
  const theme = (await load("theme", "theme.ts"))["default"];
  const blue = (await load("theme", "brand-blue.ts"))["default"];
  return build(theme as never, { prefix: "df", themes: [{ name: "diffract", theme }, { name: "blue", theme: blue, route: "island" }], adapters } as never, { adapters: { css }, theme: "diffract" } as never);
};
let fresh = 0;
const importText = async (text: string): Promise<R> => (await import(`data:text/javascript;base64,${Buffer.from(`${text}\n// ${fresh++}`).toString("base64")}`)) as R;
const camel = (name: string): string => name.replace(/-+([a-zA-Z])/g, (_, c: string) => c.toUpperCase());
const runtimeOf = async (adapters: (R | string)[] = [{ use: "css", forcedColors: true }]): Promise<string> => (await worked(adapters)).outputs["css"]!["_runtime.js"] as string;

/** A minimal element: a class set and an attribute map, as `apply` uses them. */
const element = () => {
  const classes = new Set<string>(["keep"]);
  const attrs = new Map<string, string>([["data-df-button-kind", "stale"], ["id", "x"]]);
  return { classList: { add: (c: string) => classes.add(c) }, setAttribute: (n: string, v: string) => attrs.set(n, v), removeAttribute: (n: string) => attrs.delete(n), state: () => ({ classes: [...classes], attrs: [...attrs] }) };
};
const warnings: string[] = [];
const spy = () => vi.spyOn(console, "warn").mockImplementation((m: string) => void warnings.push(m));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  warnings.length = 0;
});

describe("the class side's writer prints _runtime.js", () => {
  it("the css instance writes it into its folder, once, and the manifest lists no file for it", async () => {
    const r = await worked([{ use: "css", forcedColors: true }]);
    expect(Object.keys(r.outputs["css"]!)).toContain("_runtime.js");
    expect(r.files["_runtime.js"]).toBeUndefined();
    expect(JSON.stringify(JSON.parse(r.files["manifest.json"] as string).outputs)).not.toContain("_runtime");
  });
  it("only the writer: a second css instance prints none", async () => {
    const r = await worked([{ use: "css", forcedColors: true }, { use: "css", name: "dark", out: "dark" }]);
    expect(Object.keys(r.outputs["css"]!)).toContain("_runtime.js");
    expect(Object.keys(r.outputs["dark"] ?? {})).not.toContain("_runtime.js");
  });
  it("the text is the golden's byte for byte in every golden folder that has one (Q976), imports nothing, and stays small", async () => {
    const text = await runtimeOf();
    for (const variant of ["css-only", "css-components", "full"]) expect(text === readFileSync(golden("expected", variant, "_runtime.js"), "utf8"), variant).toBe(true);
    expect((await runtimeOf([{ use: "css", forcedColors: true, files: "components" }])) === text).toBe(true);
    expect(text).toContain("export const createHelpers");
    expect(text).not.toMatch(/^\s*import\s|\bimport\(|\brequire\(/m);
    expect([...text].every((c) => c.charCodeAt(0) < 128)).toBe(true);
    expect(gzipSync(text, { level: 9 }).length).toBeLessThan(3700); // the source, dev text included; what an app ships is the size gate's production-bundle row (M1.T6.S25)
  });
  it("an adapter that prints its own _runtime.js fails alone (a clash)", async () => {
    const own = defineAdapter({ name: "css", capabilities: css.capabilities, markup: css.markup, exports: css.exports, print: async (m: never, c: never, x: never) => [...(await css.print(m, c, x)), { path: "_runtime.js", contents: "mine" }] } as never);
    const theme = (await load("theme", "theme.ts"))["default"];
    const r = await build(theme as never, { prefix: "df", themes: [{ name: "diffract", theme }], adapters: [{ use: "css" }] } as never, { adapters: { css: own }, theme: "diffract" } as never);
    expect(r.messages.some((m) => m.level === "error" && /_runtime\.js/.test(String(m.problem)))).toBe(true);
  });
});

describe("the dev guard (H1, Q1035)", () => {
  it("every warning sits in its own try around process.env.NODE_ENV: a bundler's define drops it and its text; with no process the helpers stay quiet", async () => {
    const text = await runtimeOf();
    expect(text).not.toMatch(/\bDEV\b/); // no flag a minifier cannot fold
    const calls = text.split("\n").filter((line) => /(?<![.\w])warn\(/.test(line) && !line.startsWith("const warn ="));
    expect(calls.length).toBeGreaterThan(7);
    for (const line of calls) expect(line, line.trim()).toMatch(/try \{ if \(process\.env\.NODE_ENV !== "production"\) (return )?warn\(/); // each call sits in its own guard
    spy();
    const manifest = gold("expected", "css-only", "manifest.json");
    const dev = await importText(text);
    dev["createHelpers"](manifest).components["button"]["root"]({ kind: "nope" });
    expect(warnings).toHaveLength(1);
    warnings.length = 0;
    const folded = await importText(text.replaceAll("process.env.NODE_ENV", '"production"')); // what vite/webpack define does
    folded["createHelpers"](manifest).components["button"]["root"]({ kind: "nope" });
    expect(warnings).toEqual([]);
    vi.stubGlobal("process", undefined); // a script tag: no process at all
    const tag = await importText(text);
    tag["createHelpers"](manifest).components["button"]["root"]({ kind: "nope" });
    expect(warnings).toEqual([]);
    expect(() => tag["createHelpers"](null)).toThrow(/^createHelpers needs the data of manifest\.json \(manifest: 1\)$/); // a bad manifest throws in every build, the detail only in development (review 185)
    vi.stubGlobal("process", { env: { NODE_ENV: "development" } }); // a script tag's opt-in (Q1035)
    const optIn = await importText(text);
    optIn["createHelpers"](manifest).components["button"]["root"]({ kind: "nope" });
    expect(warnings).toHaveLength(1);
    warnings.length = 0;
    vi.unstubAllGlobals();
    vi.stubEnv("NODE_ENV", "production"); // unbundled node
    const prod = await importText(text);
    prod["createHelpers"](manifest).components["button"]["root"]({ kind: "nope" });
    expect(warnings).toEqual([]);
    vi.unstubAllEnvs();
  });
  it("a production bundle (rollup, NODE_ENV defined, terser) keeps no warning text", async () => {
    const { rollup } = await import("rollup");
    const terser = (await import("@rollup/plugin-terser")).default as unknown as () => import("rollup").Plugin; // the plugin's CJS default under NodeNext
    const text = await runtimeOf();
    const bundle = await rollup({
      input: "\0entry",
      plugins: [
        { name: "entry", resolveId: (id: string) => (id === "\0entry" || id === "\0runtime" ? id : null), load: (id: string) => (id === "\0entry" ? 'export { createHelpers, makeScope } from "\0runtime";' : id === "\0runtime" ? text : null) },
        { name: "define", transform: (code: string) => code.replaceAll("process.env.NODE_ENV", '"production"') },
        terser(),
      ],
    });
    const code = (await bundle.generate({ format: "es" })).output[0].code;
    expect(code).toContain("createHelpers needs the data of manifest.json (manifest: 1)"); // the short throw stays
    for (const phrase of ["unknown brand", "is not a value", "is a mode", "unknown prop", "not a breakpoint", "unknown name", "console.warn", ", got "]) expect(code, phrase).not.toContain(phrase);
  });
});

describe("a production bundle of a module and scope (review 185)", () => {
  it("keeps no varies text and no portal helper; a script-only import brings them", async () => {
    const { rollup } = await import("rollup");
    const terser = (await import("@rollup/plugin-terser")).default as unknown as () => import("rollup").Plugin;
    const bundle = async (source: string): Promise<string> => {
      const b = await rollup({
        input: "\0entry",
        plugins: [{ name: "entry", resolveId: (id: string) => (id === "\0entry" ? id : null), load: (id: string) => (id === "\0entry" ? source : null) }, { name: "define", transform: (code: string) => code.replaceAll("process.env.NODE_ENV", '"production"') }, terser()],
      });
      return (await b.generate({ format: "es" })).output[0].code;
    };
    const button = JSON.stringify(golden("expected", "full", "components", "button.js"));
    const index = JSON.stringify(golden("expected", "full", "index.js"));
    const lean = await bundle(`export { default } from ${button}; export { scope } from ${index};`);
    expect(lean).not.toContain("within(root/hover)"); // a varies entry
    expect(lean).not.toContain("closest"); // portalProps
    expect(lean).not.toContain(":not(["); // selector's code
    const full = await bundle(`export { default } from ${button}; export { scope, portalProps, selector } from ${index};`);
    expect(full).toContain("closest");
    expect(full).toContain(":not([");
  });
});

describe("selector() on what is not a part (review 185)", () => {
  it("a rootless component, an element helper or nothing: a dev warning and an empty selector, no throw", async () => {
    const h = (await importText(await runtimeOf()))["createHelpers"]({ manifest: 1, modes: {}, scopes: {}, components: { nr: { axes: { size: { attribute: "data-x-nr-size", values: ["a", "b"], default: "a", parts: ["item"] } }, modes: {}, parts: { item: { anchor: "x-nr-item", className: "x-nr-item", attributes: ["data-x-nr-size"] } } } } });
    spy();
    const nr = h["components"]["nr"];
    expect(h["selector"](nr.item, { size: "b" })).toBe('.x-nr-item[data-x-nr-size="b"]');
    warnings.length = 0;
    expect(h["selector"]({ ...nr }, { size: "b" })).toBe(""); // a rootless component's data
    expect(h["selector"](() => ({}), {})).toBe(""); // an element helper carries no axes
    expect(h["selector"](undefined)).toBe("");
    expect(warnings).toHaveLength(3);
    expect(warnings[0]).toContain("selector: not a part helper");
  });
});

describe("behaviour equal to the golden component modules", () => {
  const inputsOf = (axes: R, modes: R): R[] => {
    const list: R[] = [{}, { className: "mt-2" }, { className: "" }, { nope: 1 }, { kind: undefined }];
    for (const [name, axis] of Object.entries<R>(axes)) {
      for (const v of axis["values"]) list.push({ [camel(name)]: v }, { [camel(name)]: v, className: "x" });
      list.push({ [camel(name)]: "unknown-value" });
    }
    for (const name of Object.keys(modes)) list.push({ [camel(name)]: "dark" });
    list.push(Object.fromEntries(Object.entries<R>(axes).map(([n, a]) => [camel(n), a["values"][a["values"].length - 1]])));
    return list;
  };
  it("every part of the css-only and full manifests: result, selector, toAttrs, toHtml, apply, warnings, $axes, $modes, $part", async () => {
    const built = await importText(await runtimeOf());
    const gld = await load("expected", "css-only", "_runtime.js");
    spy();
    let calls = 0;
    for (const variant of ["css-only", "full"]) {
      const manifest = gold("expected", variant, "manifest.json");
      const helpers = built["createHelpers"](manifest);
      for (const [component, entry] of Object.entries<R>(manifest["components"])) {
        const module = (await load("expected", variant, "components", `${component}.js`))["default"];
        const made = helpers.components[camel(component)];
        expect(made["$axes"]).toEqual(module["$axes"]);
        expect(made["$modes"]).toEqual(module["$modes"]);
        for (const part of Object.keys(entry["parts"])) {
          const fromGolden = module[camel(part)];
          const fromBuilt = made[camel(part)];
          expect(made["$part"](part)).toBe(fromBuilt);
          expect(fromBuilt.className, `${component}.${part}`).toBe(fromGolden.className);
          expect(fromBuilt.anchor).toBe(fromGolden.anchor);
          expect(fromBuilt.attributes).toEqual(fromGolden.attributes);
          for (const props of inputsOf(entry["axes"] ?? {}, entry["modes"] ?? {})) {
            const mark = warnings.length;
            const a = fromGolden(props, { instance: "inst" });
            const warnedGolden = warnings.splice(mark);
            const b = fromBuilt(props, { instance: "inst" });
            const warnedBuilt = warnings.splice(mark);
            expect(b, `${component}.${part} ${JSON.stringify(props)}`).toEqual(a);
            expect(warnedBuilt).toEqual(warnedGolden);
            expect(helpers.selector(fromBuilt, props)).toBe(gld["selector"](fromGolden, props));
            expect(built["toAttrs"](b)).toEqual(gld["toAttrs"](a));
            expect(built["toHtml"](b)).toBe(gld["toHtml"](a));
            const ea = element();
            const eb = element();
            gld["apply"](ea, a);
            helpers.apply(eb, b);
            expect(eb.state()).toEqual(ea.state());
            calls++;
          }
        }
      }
    }
    expect(calls).toBeGreaterThan(50);
  });
  it("lookup, scope, portalHost and portalProps equal the golden index.js", async () => {
    const built = await importText(await runtimeOf());
    const gld = await load("expected", "css-only", "_runtime.js");
    const index = await load("expected", "css-only", "index.js");
    const helpers = built["createHelpers"](gold("expected", "css-only", "manifest.json"));
    spy();
    const map = { a: 1 };
    expect([built["lookup"](map, "a"), built["lookup"](map, "b"), built["lookup"](map, "toString")]).toEqual([gld["lookup"](map, "a"), gld["lookup"](map, "b"), gld["lookup"](map, "toString")]);
    expect(warnings.length).toBe(4); // "b" and "toString" are unknown, in each runtime
    expect(warnings.slice(0, 2)).toEqual(warnings.slice(2));
    warnings.length = 0;
    for (const input of [undefined, "blue", "nope", { brand: "blue" }, { theme: "dark" }, { theme: "purple" }, { nope: "x" }, { brand: "blue", tone: "danger", size: undefined }]) {
      const mark = warnings.length;
      const a = index["scope"](input);
      const wa = warnings.splice(mark);
      const b = helpers.scope(input);
      expect(b, JSON.stringify(input)).toEqual(a);
      expect(warnings.splice(mark)).toEqual(wa);
    }
    for (const input of [undefined, {}, { scope: "blue" }, { modes: { theme: "dark" } }, { scope: "blue", modes: { tone: "danger" } }]) expect(helpers.portalHost(input as never)).toEqual(index["portalHost"](input));
    const trigger = { closest: (sel: string) => ({ getAttribute: () => `v${sel}` }) };
    expect(helpers.portalProps(trigger)).toEqual(index["portalProps"](trigger));
    expect(helpers.portalProps(undefined)).toEqual(index["portalProps"](undefined));
  });
});

describe("the extras, harmony and synthetic manifests", () => {
  const helpersOf = async (manifest: R): Promise<R> => (await importText(await runtimeOf()))["createHelpers"](manifest) as R;
  it("extras: instance parts, part-filtered axes, h2 instance overrides, the responsive form", async () => {
    const m = gold("extras", "expected", "manifest.json");
    const h = await helpersOf(m);
    spy();
    expect(Object.keys(h["components"]["card"]).filter((k) => !k.startsWith("$"))).toEqual(["root", "header", "body"]);
    expect(h["components"]["card"]["header"]({ size: "sm" })).toEqual({ className: "ex-card-header" }); // size belongs to root only
    expect(warnings.length).toBe(1);
    warnings.length = 0;
    expect(h["components"]["card"]["root"]({ size: "sm" })).toEqual({ className: "ex-card", "data-ex-card-size": "sm" });
    const item = h["components"]["rail"]["item"]();
    expect(h["components"]["button"]["root"]({ tone: "accent" }, { instance: item }).className).toBe(`ex-button ${item.className}`);
    expect(h["components"]["button"]["root"]({}, { instance: "ex-rail-item" }).className).toBe("ex-button ex-rail-item");
    expect(warnings).toEqual([]);
    expect(h["components"]["badge"]["root"]({ size: { base: "cozy", md: "roomy" } })).toEqual({ className: "ex-badge", "data-ex-badge-size": "cozy", "data-ex-badge-size-md": "roomy" }); // Q979: base the plain attribute, a breakpoint its own
    expect(warnings).toEqual([]);
    expect(h["scope"]({ density: "compact" })).toEqual({ "data-ex-density": "compact" });
  });
  it("harmony: a manifest with no components", async () => {
    const h = await helpersOf(gold("harmony", "expected", "manifest.json"));
    spy();
    expect(h["scope"]()).toEqual({});
    expect(typeof h["portalProps"]).toBe("function");
    expect(warnings).toEqual([]);
  });
  const synthetic = {
    manifest: 1,
    modes: { rtl: { attribute: "data-x-rtl", values: [false, true], default: false }, "high-contrast": { attribute: "data-x-hc", values: ["off", "on"], default: "off" } },
    scopes: { blue: { route: "island", attributes: { "data-x-brand": "blue" } } },
    components: {
      "icon-button": {
        axes: { elevated: { attribute: "data-x-icon-button-elevated", values: [false, true], default: false, parts: ["root"] }, "tone-kind": { attribute: "data-x-icon-button-tone-kind", values: ["a", "b"], default: "a", parts: ["root"] } },
        modes: { "high-contrast": ["off", "on"] },
        parts: { root: { anchor: "x-icon-button", className: "x-icon-button", attributes: ["data-x-icon-button-elevated", "data-x-icon-button-tone-kind", "data-x-hc"] }, "header-cell": { anchor: "x-ib-header-cell", className: "x-ib-header-cell", attributes: [] } },
      },
    },
  };
  it("on/off axes and modes (M1): true writes an empty value, false none (a mode: \"false\"); the selector", async () => {
    const h = await helpersOf(synthetic);
    spy();
    const root = h["components"]["iconButton"]["root"];
    expect(root({ elevated: true })).toEqual({ className: "x-icon-button", "data-x-icon-button-elevated": "" });
    expect(root({ elevated: false })).toEqual({ className: "x-icon-button" });
    expect(root({ toneKind: "b" })).toEqual({ className: "x-icon-button", "data-x-icon-button-tone-kind": "b" });
    expect(warnings).toEqual([]);
    root({ elevated: "yes" });
    expect(warnings.length).toBe(1);
    expect(h["selector"](root, { elevated: true })).toBe('.x-icon-button[data-x-icon-button-elevated]:not([data-x-icon-button-elevated="false"])');
    expect(h["selector"](root, { elevated: false })).toBe(".x-icon-button:not([data-x-icon-button-elevated])");
    expect(h["scope"]({ rtl: true })).toEqual({ "data-x-rtl": "" });
    expect(h["scope"]({ rtl: false })).toEqual({ "data-x-rtl": "false" });
    expect(h["scope"]({ highContrast: "on" })).toEqual({ "data-x-hc": "on" });
    expect(h["components"]["iconButton"]["$modes"]).toEqual({ highContrast: ["off", "on"] });
    expect(Object.keys(h["components"]["iconButton"]["$axes"])).toEqual(["elevated", "toneKind"]);
    expect(typeof h["components"]["iconButton"]["headerCell"]).toBe("function");
  });
  it("apply and toHtml work on a scope() result: no class when there is none (M2)", async () => {
    const h = await helpersOf(synthetic);
    const el = element();
    h["apply"](el, h["scope"]({ rtl: true }));
    expect(el.state().attrs).toContainEqual(["data-x-rtl", ""]);
    expect(el.state().classes).toEqual(["keep"]);
    expect(h["toHtml"](h["scope"]({ rtl: true, highContrast: "on" }))).toBe('data-x-rtl data-x-hc="on"');
    expect(h["toAttrs"](h["scope"]())).toEqual({});
    expect(h["toHtml"](h["scope"]())).toBe("");
  });
  it("an unknown component or part warns in dev and never throws; the unknown prop and value warn too (Q978)", async () => {
    const h = await helpersOf(synthetic);
    spy();
    expect(() => h["components"]["nope"]["root"]()).not.toThrow();
    expect(() => h["components"]["iconButton"]["nope"]()).not.toThrow();
    expect(warnings.length).toBe(3);
    expect(warnings[0]).toContain('unknown component "nope"');
    expect(warnings[2]).toContain('unknown part of icon-button "nope"');
  });
  it("one clear dev error for no argument, a string, or a manifest that is not version 1", async () => {
    const create = ((await importText(await runtimeOf()))["createHelpers"]) as (m?: unknown) => unknown;
    for (const bad of [undefined, null, "manifest.json", { manifest: 2 }, {}]) expect(() => create(bad), String(bad)).toThrow(/createHelpers needs the data of manifest\.json \(manifest: 1\)/);
  });
});
