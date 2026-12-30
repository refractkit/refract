// A component that wraps a part with its own override defaults, and the same classes written by hand: which value an element ends with, read from the printed sheet with the cascade resolver (`cascade.ts`).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { build } from "@refractkit/core/build";
import { ref } from "@refractkit/core";
import { css } from "../src/index.ts";
import { parseSheets, resolve } from "./cascade.ts";
import type { Sheet } from "./cascade.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Part = (props?: R | null, overrides?: R) => R;

const THEME: R = {
  breakpoints: { md: 768 },
  colors: { ink: "#0e1117", surface: "#ffffff", brand: "#6d28d9", deep: "#4c1d95", soft: "#ede9fe" },
  layout: { spacing: { sm: 8, md: 16, lg: 24, xl: 32 } },
  utilities: { spacing: { at: ["md"], states: ["hover"] }, colors: { states: ["hover", "disabled"] } },
  components: {
    button: {
      css: { padding: ref("layout.spacing.sm"), background: ref("colors.brand") },
      when: [
        { if: { state: "hover" }, css: { background: ref("colors.deep") } },
        { if: { state: "disabled" }, css: { background: ref("colors.soft") } },
      ],
      axes: { kind: { solid: { css: { color: ref("colors.surface") } }, soft: { css: { color: ref("colors.brand") } } } },
    },
    chip: { axes: { size: { sm: { css: { padding: ref("layout.spacing.sm") } }, md: { css: { padding: ref("layout.spacing.md") } } } } },
  },
};

const MD = "(width >= 768px)";
let dir: string;
let button: Part;
let chip: Part;
let toAttrs: (result: R) => R;
let toHtml: (result: R) => string;
let apply: (element: unknown, result: R) => void;
let sheet: Sheet;

/** The sheet as `cascade.ts` reads it: a property as a custom property, `padding` also setting its longhand `padding-inline` where it stands, a pseudo-class as an attribute, a class with no escapes. */
const readable = (text: string): string =>
  text
    .replace(/\\(.)/g, "_")
    .replace(/([{;]\s*)padding:([^;}]+)/g, "$1padding:$2; padding-inline:$2")
    .replace(/([{;]\s*)([a-z][a-z-]*):/g, "$1--p-$2:")
    .replace(/--p-background-color:/g, "--p-background:")
    .replace(/(?<![:\w-]):(hover|focus-visible|focus|active|disabled)\b/g, "[data-is-$1]");

beforeAll(async () => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined); // the override warnings are `override-warning.test.ts`'s
  const r = await build(structuredClone(THEME) as never, { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const files = r.outputs["css"] as Record<string, string>;
  dir = mkdtempSync(join(tmpdir(), "refract-wrapper-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  const load = async (path: string): Promise<R> => (await import(pathToFileURL(join(dir, path)).href)) as R;
  button = (await load("components/button.js"))["default"] as Part;
  chip = (await load("components/chip.js"))["default"] as Part;
  ({ toAttrs, toHtml, apply } = (await load("_runtime.js")) as { toAttrs: typeof toAttrs; toHtml: typeof toHtml; apply: typeof apply });
  sheet = parseSheets(readable(files["theme.css"]!));
});
afterAll(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

interface At {
  is?: string[];
  md?: boolean;
}
/** A property's value on an element with these classes and attributes. */
const value = (className: string, property: string, { is = [], md = false }: At = {}, attrs: R = {}): string | undefined => {
  const on = Object.fromEntries(is.map((x) => [`data-is-${x}`, ""]));
  const el = { classes: className.split(" ").map((c) => c.replace(/[^\w-]/g, "_")), attrs: { ...attrs, ...on } };
  return resolve(sheet, [{ attrs: {} }, el], { media: ["(hover: hover)", ...(md ? [MD] : [])] }).get(`--p-${property}`);
};
const of = (result: R, property: string, at: At = {}): string | undefined => {
  const { className, ...attrs } = result;
  return value(className as string, property, at, attrs);
};
/** The value that a class of the sheet writes, read from an element that has it alone. */
const only = (name: string, property: string, at: At = {}): string => value(name, property, at)!;

/** The wrapper of the docs: its own default first, the caller's object over it. */
const save = (overrides?: R, props: R = {}): R => button(props, { padding: "lg", ...overrides });

describe("a component with its own override defaults", () => {
  it("the default holds, and a caller's property replaces it", () => {
    expect(save().className).toBe("df-button df-p-lg");
    expect(save({ padding: "md" }).className).toBe("df-button df-p-md");
    expect(save({ color: "ink" }).className).toBe("df-button df-p-lg df-text-ink");
    expect(of(save(), "padding")).toBe(only("df-p-lg", "padding"));
    expect(of(save({ padding: "md" }), "padding")).toBe(only("df-p-md", "padding"));
  });
  it("it replaces the property whole: a map with no base leaves the part's own padding at rest; a base in the map keeps the default", () => {
    const hover = save({ padding: { hover: "sm" } });
    expect(hover.className).toBe("df-button df-hover:p-sm");
    expect(of(hover, "padding")).toBe(of(button(), "padding"));
    const kept = save({ padding: { base: "lg", hover: "md" } });
    expect(of(kept, "padding")).toBe(only("df-p-lg", "padding"));
    expect(of(kept, "padding", { is: ["hover"] })).toBe(only("df-hover:p-md", "padding", { is: ["hover"] }));
    // the docs' own pair, at both widths
    const [wide, wideKept] = [save({ padding: { md: "md" } }), save({ padding: { base: "lg", md: "md" } })];
    expect(of(wide, "padding")).toBe(of(button(), "padding"));
    expect(of(wideKept, "padding")).toBe(only("df-p-lg", "padding"));
    for (const x of [wide, wideKept]) expect(of(x, "padding", { md: true })).toBe(only("df-md:p-md", "padding", { md: true }));
  });
  it("a longhand beside the default shorthand: both classes, the longhand wins its sides", () => {
    const both = save({ paddingInline: "sm" });
    expect(both.className).toBe("df-button df-p-lg df-px-sm");
    expect(of(both, "padding")).toBe(only("df-p-lg", "padding"));
    expect(of(both, "padding-inline")).toBe(only("df-px-sm", "padding-inline"));
    // the other way round: a longhand default beats the caller's shorthand on its sides
    const kept = button({}, { paddingInline: "lg", ...{ padding: "sm" } });
    expect(of(kept, "padding")).toBe(only("df-p-sm", "padding"));
    expect(of(kept, "padding-inline")).toBe(only("df-px-lg", "padding-inline"));
  });
  it("undefined or null from the caller drops the default; `??` keeps it", () => {
    for (const none of [undefined, null]) expect(save({ padding: none }).className).toBe("df-button");
    const keeping = (overrides?: R): R => button({}, { ...overrides, padding: overrides?.["padding"] ?? "lg" });
    expect(keeping({ padding: undefined }).className).toBe("df-button df-p-lg");
    expect(keeping({ padding: "md" }).className).toBe("df-button df-p-md");
    expect(keeping().className).toBe("df-button df-p-lg");
  });
  it("a default that replaces what an axis sets logs the message once, and not when the call names the axis", () => {
    const warn = vi.mocked(console.warn);
    const said = (run: () => unknown): string[] => {
      warn.mockClear();
      run();
      return warn.mock.calls.map((c) => String(c[0]));
    };
    const wrapper = (props?: R, overrides?: R): R => chip(props, { padding: "lg", ...overrides });
    expect(said(() => wrapper({ size: "md" }))).toEqual([]);
    expect(said(() => [wrapper(), wrapper()])).toEqual([expect.stringContaining('chip.root: padding "lg" now shows for every size')]);
    expect(said(() => save())).toEqual([]);
  });
  it("its overrides prop is typed by the generated module, the defaults checked with satisfies", () => {
    const sample = [
      'import button, { type ButtonOverrides, type ButtonRootProps } from "./components/button.js";',
      'const defaults = { padding: "lg" } satisfies ButtonOverrides;',
      "export const save = ({ overrides, ...props }: ButtonRootProps & { overrides?: ButtonOverrides }) => button(props, { ...defaults, ...overrides });",
      'save({ kind: "soft", overrides: { padding: { base: "md", hover: "sm" }, paddingInline: undefined } });',
    ].join("\n");
    const problems = (text: string): string[] => {
      writeFileSync(join(dir, "sample.ts"), text);
      const program = ts.createProgram([join(dir, "sample.ts")], { noEmit: true, strict: true, exactOptionalPropertyTypes: true, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, lib: ["lib.es2022.d.ts"], types: [], skipLibCheck: false });
      return ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, " "));
    };
    expect(problems(sample)).toEqual([]);
    expect(problems(sample.replace('padding: "lg" }', 'padding: "huge" }')).join()).toContain('"huge"');
  });
});

const CASES: { name: string; props?: R; override: R; className: string; property: string; at?: At }[] = [
  { name: "a plain value", override: { padding: "lg" }, className: "df-p-lg", property: "padding" },
  { name: "a state", override: { backgroundColor: { hover: "surface" } }, className: "df-hover:bg-surface", property: "background", at: { is: ["hover"] } },
  { name: "a width", override: { padding: { md: "lg" } }, className: "df-md:p-lg", property: "padding", at: { md: true } },
  { name: "an axis value the part varies", props: { kind: "soft" }, override: { color: "ink" }, className: "df-text-ink", property: "color" },
  { name: "a disabled part, a class with no condition", override: { backgroundColor: "surface" }, className: "df-bg-surface", property: "background", at: { is: ["disabled"] } },
  { name: "a disabled part, a disabled class", override: { backgroundColor: { disabled: "surface" } }, className: "df-disabled:bg-surface", property: "background", at: { is: ["disabled"] } },
  { name: "a disabled part under the pointer, a hover class", override: { backgroundColor: { hover: "ink" } }, className: "df-hover:bg-ink", property: "background", at: { is: ["disabled", "hover"] } },
];

describe("a class written by hand has the effect of the override", () => {
  it.each(CASES)("$name: the override writes this class and nothing else, beside className too", ({ props = {}, override, className }) => {
    const byProp = button(props, override);
    expect(byProp["className"]).toBe(`${button(props)["className"]} ${className}`);
    expect(toHtml(button({ ...props, className }))).toBe(toHtml(byProp));
    expect(toAttrs(button({ ...props, className }))).toEqual(toAttrs(byProp));
  });
  it("the cases decide something: each class shows, save where the part's own disabled background is later", () => {
    const kept = ["a disabled part, a class with no condition", "a disabled part under the pointer, a hover class"];
    for (const c of CASES) {
      const [with_, without] = [of(button(c.props, c.override), c.property, c.at), of(button(c.props), c.property, c.at)];
      if (kept.includes(c.name)) expect(with_, c.name).toBe(without);
      else expect(with_, c.name).not.toBe(without);
    }
    expect(of(button({}, { backgroundColor: "surface" }), "background")).toBe(only("df-bg-surface", "background"));
  });
});

it("a later `apply` takes off the override's class, not one that came through `className`", () => {
  const classes = new Set<string>();
  const element = { classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c), contains: (c: string) => classes.has(c) }, setAttribute: () => undefined, removeAttribute: () => undefined };
  apply(element, button({ className: "df-p-md" }, { color: "ink" }));
  apply(element, button());
  expect([...classes].sort()).toEqual(["df-button", "df-p-md"]);
});

describe("a class and an override of one property: the sheet's order decides", () => {
  it.each([
    ["df-p-md", { padding: "lg" }, "df-p-md"],
    ["df-p-lg", { padding: "md" }, "df-p-md"],
    ["df-p-xl", { padding: "sm" }, "df-p-xl"],
    ["df-p-lg", { padding: "xl" }, "df-p-xl"],
  ])("%s beside %o: %s", (className, override, winner) => {
    const result = button({ className }, override);
    expect(value(result["className"], "padding")).toBe(only(winner, "padding"));
    expect(only("df-p-md", "padding")).not.toBe(only("df-p-lg", "padding"));
  });
  it("a condition counts before the name, from either side", () => {
    const hover = { is: ["hover"] };
    for (const result of [button({ className: "df-hover:p-lg" }, { padding: "md" }), button({ className: "df-p-md" }, { padding: { hover: "lg" } })])
      expect(of(result, "padding", hover)).toBe(only("df-hover:p-lg", "padding", hover));
  });
});
