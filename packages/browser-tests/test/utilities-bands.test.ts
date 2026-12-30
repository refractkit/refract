// M2.5.T2.S2 (ADR 0007 decision 6): utility classes against a component's parts, and against each other, in a browser, on a sheet the css adapter prints. A utility sits in its band's `utilities` layer (an env class in
// `refract.env.utilities`): it beats the part in its own band and loses to the part's later bands. Between utilities the order is the one of docs/theme/utilities.md, "Where a class sits in the cascade".
// Every case runs with its classes in both orders of the `class` attribute, and every class of a case is also read alone on a plain element in the same situation, so a class that loses is known to have held.
import { afterAll, describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { defineAdapter } from "@refractkit/core/adapter";
import type { ThemeModel } from "@refractkit/core/adapter";
import { css } from "@refractkit/css";
import { ENGINES, withPage } from "../src/index.ts";
import type { Engine, Page } from "../src/index.ts";

const UNITS = [10, 11, 12] as const;
const theme = {
  format: 2,
  breakpoints: { md: 768, lg: 1024 },
  containers: { card: { sizes: { md: 440, lg: 600 } }, side: { sizes: { md: 300 } } },
  modes: { size: ["sm", "md", "lg"], density: ["roomy", "compact"] },
  colors: { paint: ["#aa0000", "#00aa00"], ink: "#0000aa" },
  layout: { spacing: Object.fromEntries(UNITS.map((n) => [`u${n}`, n])) },
  components: {
    mixins: {
      box: { css: { paddingLeft: { ref: "layout.spacing.u11" }, paddingRight: { ref: "layout.spacing.u11" } }, states: { hover: { css: { paddingLeft: { ref: "layout.spacing.u12" } } } } },
      later: { css: { paddingLeft: { ref: "layout.spacing.u10" } } },
      wide: { css: { paddingLeft: { ref: "layout.spacing.u11" } }, at: { md: { css: { paddingLeft: { ref: "layout.spacing.u12" } } } } },
      dense: { css: { paddingLeft: { ref: "layout.spacing.u11" } }, when: [{ if: { mode: { density: "compact" } }, css: { paddingLeft: { ref: "layout.spacing.u12" } } }] },
      calm: { css: { paddingLeft: { ref: "layout.spacing.u11" } }, when: [{ if: { env: ["reduced-motion"] }, css: { paddingLeft: { ref: "layout.spacing.u12" } } }] },
      ink: { css: { backgroundColor: { ref: "colors.paint" } } },
    },
    button: {
      parts: {
        root: {
          element: "button",
          css: { paddingLeft: "1px", paddingRight: "1px", backgroundColor: { ref: "colors.paint" } },
          states: { hover: { css: { paddingLeft: "2px", paddingRight: "2px" } }, active: { css: { paddingLeft: "7px" } }, pressed: { css: { paddingLeft: "3px" } }, invalid: { css: { paddingLeft: "6px" } }, disabled: { css: { paddingLeft: "4px", paddingRight: "4px" } } },
          when: [{ if: { env: ["reduced-motion"] }, css: { paddingLeft: "5px" } }],
        },
      },
    },
  },
  utilities: {
    spacing: {
      include: { properties: ["padding", "paddingInline", "paddingLeft", "paddingRight"] },
      states: ["hover", "active", "pressed", "invalid", "disabled", "data-state=open", "aria-busy", "group-hover", "group-data-state=open", "group-aria-busy", "focusVisible"],
      at: ["md", "lg"],
      containers: ["card/md", "card/lg", "side/md"],
      env: ["rtl", "ltr", "print", "reduced-motion", "forced-colors", "more-contrast"],
      modes: ["size=md", "size=lg", "density=compact"],
    },
    colors: { include: { properties: ["backgroundColor"], tokens: ["colors.ink"] }, modes: ["dark"] },
    // listed in another order than the theme's, which decides
    mixins: ["later", "box", "wide", "dense", "calm", "ink"].map((n) => `components.mixins.${n}`),
  },
};

interface Sheet { css: string; model: ThemeModel; anchors: Record<string, string>; partClass: string }
async function sheetOf(): Promise<Sheet> {
  let model: ThemeModel | undefined;
  const spy = defineAdapter({ ...css, print: (m, core, ctx) => ((model = m), css.print(m, core, ctx)) });
  const r = await build(theme as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css: spy } } as never);
  expect(r.messages.filter((m) => m.level !== "note")).toEqual([]);
  const raw = (r as unknown as { files: Record<string, unknown> }).files["manifest.json"];
  const manifest = (typeof raw === "string" ? JSON.parse(raw) : raw) as { containers: Record<string, { anchor: string }>; components: { button: { parts: { root: { className: string } } } } };
  return { css: (r.outputs["css"] as Record<string, string>)["theme.css"]!, model: model!, anchors: Object.fromEntries(Object.entries(manifest.containers).map(([n, c]) => [n, c.anchor])), partClass: manifest.components.button.parts.root.className };
}

/** What holds on the element, around it and in the browser. */
interface Situation {
  attrs?: string;
  /** Elements around the subject, outer first: their attributes. */
  around?: readonly string[];
  /** Containers around the subject, each 700px wide, so every size holds. */
  containers?: readonly ("card" | "side")[];
  /** Focused as from the keyboard. */
  focus?: boolean;
  hover?: boolean;
  active?: boolean;
  width?: number;
  media?: { media?: "print"; reducedMotion?: "reduce"; forcedColors?: "active"; contrast?: "more"; colorScheme?: "dark" };
}
interface Case {
  name: string;
  /** The utility classes, without the prefix. */
  classes: readonly string[];
  at?: Situation;
  /** The property a number is read from; `paddingLeft` when unset. */
  property?: "paddingRight";
  /** `paddingLeft` (or `property`) in px, or a reference colour by name (`REFS`): then the property read is `backgroundColor`. */
  want: number | "ink" | "paint" | "paint-dark";
  /** The part without any class, in the same situation: the value the classes are up against. */
  part?: number | "ink" | "paint" | "paint-dark";
  /** The classes whose condition does not hold in this situation: alone on a plain element they set nothing. */
  off?: readonly string[];
  /** What a mixin's class gives alone in this situation, by class; every other class says it in its name. */
  alone?: Readonly<Record<string, number | "ink" | "paint" | "paint-dark">>;
}

const open = '"open"';
const DARK = ['data-df-theme="dark"'];
const c = (name: string, classes: string, want: Case["want"], at?: Situation, part?: Case["part"], off?: string): Case => ({ name, classes: classes.split(" "), want, ...(at && { at }), ...(part !== undefined && { part }), ...(off && { off: off.split(" ") }) });
const m = (name: string, classes: string, want: Case["want"], alone: NonNullable<Case["alone"]>, at?: Situation, part?: Case["part"]): Case => ({ ...c(name, classes, want, at, part), alone });
const right = (k: Case): Case => ({ ...k, property: "paddingRight" });
const rm = { reducedMotion: "reduce" } as const, fc = { forcedColors: "active" } as const, mc = { contrast: "more" } as const;
const disabled = "disabled", pressed = 'aria-pressed="true"', invalid = 'aria-invalid="true"', busy = 'aria-busy="true"', state = `data-state=${open}`;
const size = (v: string): string => `data-df-size="${v}"`, compact = 'data-df-density="compact"';

export const CASES: readonly Case[] = [
  // ---- a mixin as a class: against the part, band by band, and against a property class and another mixin
  m("mixin: beats the part's base rule", "components-box", 11, { "components-box": 11 }, {}, 1),
  m("mixin: its hover beats the part's hover", "components-box", 12, { "components-box": 12 }, { hover: true }, 2),
  m("mixin: loses to the part's pressed", "components-box", 3, { "components-box": 11 }, { attrs: pressed }, 3),
  m("mixin: its hover loses to the part's disabled", "components-box", 4, { "components-box": 12 }, { attrs: disabled, hover: true }, 4),
  m("mixin: a property class beats it", "components-box pl-u10", 10, { "components-box": 11 }, {}, 1),
  { ...m("mixin: a property class wins its side only", "components-box pl-u10", 11, { "components-box": 11, "pl-u10": 0 }, {}, 1), property: "paddingRight" },
  m("mixin: its hover beats a plain property class", "components-box pl-u10", 12, { "components-box": 12 }, { hover: true }, 2),
  m("mixin: a hover: class beats its hover", "components-box hover:pl-u10", 10, { "components-box": 12 }, { hover: true }, 2),
  m("mixin: of two, the later in the theme", "components-box components-later", 10, { "components-box": 11, "components-later": 10 }, {}, 1),
  m("mixin: below md", "components-wide", 11, { "components-wide": 11 }, { width: 500 }, 1),
  m("mixin: from md", "components-wide", 12, { "components-wide": 12 }, { width: 900 }, 1),
  m("mixin: a plain class beats its md rule", "components-wide pl-u10", 10, { "components-wide": 12 }, { width: 900 }, 1),
  m("mixin: outside the mode", "components-dense", 11, { "components-dense": 11 }, {}, 1),
  m("mixin: in the mode", "components-dense", 12, { "components-dense": 12 }, { around: [compact] }, 1),
  m("mixin: its env rule beats the part's", "components-calm", 12, { "components-calm": 12 }, { media: rm }, 5),
  m("mixin: a plain property class loses to its env rule", "components-calm pl-u10", 12, { "components-calm": 12 }, { media: rm }, 5),
  m("mixin: a property class's colour beats it", "components-ink bg-ink", "ink", { "components-ink": "paint" }, {}, "paint"),
  m("mixin: a token with two values, dark", "components-ink", "paint-dark", { "components-ink": "paint-dark" }, { around: DARK }, "paint-dark"),
  // ---- parts against utilities, band by band
  c("base: class beats the part's base rule", "pl-u10", 10, {}, 1),
  c("base: class loses to the part's hover", "pl-u10", 2, { hover: true }, 2),
  c("base: class loses to the part's pressed", "pl-u10", 3, { attrs: pressed }, 3),
  c("base: class loses to the part's disabled", "pl-u10", 4, { attrs: disabled }, 4),
  c("base: class loses to the part's env rule", "pl-u10", 5, { media: rm }, 5),
  c("interactive: hover: beats the part's hover", "hover:pl-u10", 10, { hover: true }, 2),
  c("interactive: hover: beats the part's active (same band)", "hover:pl-u10", 10, { active: true }, 7),
  c("interactive: hover: loses to the part's pressed", "hover:pl-u10", 3, { hover: true, attrs: pressed }, 3),
  c("interactive: hover: loses to the part's disabled", "hover:pl-u10", 4, { hover: true, attrs: disabled }, 4),
  c("selected: pressed: beats the part's pressed", "pressed:pl-u10", 10, { attrs: pressed }, 3),
  c("selected: pressed: loses to the part's disabled", "pressed:pl-u10", 4, { attrs: `${pressed} ${disabled}` }, 4),
  c("selected: pressed: loses to the part's invalid", "pressed:pl-u10", 6, { attrs: `${pressed} ${invalid}` }, 6),
  c("invalid-disabled: disabled: beats the part's disabled", "disabled:pl-u10", 10, { attrs: disabled }, 4),
  c("invalid-disabled: invalid: beats the part's invalid", "invalid:pl-u10", 10, { attrs: invalid }, 6),
  c("invalid-disabled: disabled: loses to the part's env rule", "disabled:pl-u10", 5, { attrs: disabled, media: rm }, 5),
  c("env: reduced-motion: beats the part's env rule", "reduced-motion:pl-u10", 10, { media: rm }, 5),
  // the right side has no env rule, so the class is up against the state's rule itself
  right(c("env: reduced-motion: beats the part's hover", "reduced-motion:pr-u10", 10, { media: rm, hover: true }, 2)),
  right(c("env: reduced-motion: beats the part's disabled", "reduced-motion:pr-u10", 10, { media: rm, attrs: disabled }, 4)),
  // ---- utilities with each other: shorthand, prefix beside a plain class
  c("same condition: px after p", "p-u10 px-u11", 11, {}, 1),
  c("same condition: pl after p", "p-u11 pl-u10", 10, {}, 1),
  c("prefix beside plain: at rest the plain class", "pl-u10 hover:pl-u11", 10, {}, 1, "hover:pl-u11"),
  c("prefix beside plain: hovered the hover: class", "pl-u10 hover:pl-u11", 11, { hover: true }, 2),
  // ---- group 1 and 2: no prefix, breakpoints, print, direction
  c("below md: the plain class", "pl-u10 md:pl-u11", 10, { width: 500 }, 1, "md:pl-u11"),
  c("breakpoint beats no prefix", "pl-u10 md:pl-u11", 11, { width: 900 }, 1),
  c("wider breakpoint later", "md:pl-u11 lg:pl-u12", 12, {}, 1),
  c("print: after breakpoints", "lg:pl-u11 print:pl-u10", 10, { media: { media: "print" } }, 1),
  c("rtl: after print:", "print:pl-u11 rtl:pl-u10", 10, { media: { media: "print" }, around: ['dir="rtl"'] }, 1),
  c("direction against a width: rtl:p beats lg:p", "rtl:p-u10 lg:p-u11", 10, { around: ['dir="rtl"'] }, 1),
  c("direction against a width: rtl:px beats lg:px", "rtl:px-u10 lg:px-u11", 10, { around: ['dir="rtl"'] }, 1),
  c("direction against a width: rtl:p beats lg:px", "rtl:p-u10 lg:px-u11", 10, { around: ['dir="rtl"'] }, 1),
  c("direction against a width: ltr: beats lg:", "ltr:pl-u10 lg:pl-u11", 10, {}, 1),
  // ---- group 3: containers
  c("container against a direction", "rtl:pl-u11 @card/md:pl-u10", 10, { around: ['dir="rtl"'], containers: ["card"] }, 1),
  c("container against a breakpoint", "lg:pl-u11 @card/md:pl-u10", 10, { containers: ["card"] }, 1),
  c("wider container size later", "@card/md:pl-u11 @card/lg:pl-u10", 10, { containers: ["card"] }, 1),
  c("of two containers, the one declared later", "@card/lg:pl-u11 @side/md:pl-u10", 10, { containers: ["card", "side"] }, 1),
  c("of two containers, declared later, outer in markup", "@card/lg:pl-u11 @side/md:pl-u10", 10, { containers: ["side", "card"] }, 1),
  // ---- group 4: modes
  c("mode against a container", "@card/lg:pl-u11 size=md:pl-u10", 10, { containers: ["card"], around: [size("md")] }, 1),
  c("a later value of a mode", "size=md:pl-u11 size=lg:pl-u10", 10, { around: [size("md"), size("lg")] }, 1),
  c("a later value of a mode, outer in markup", "size=md:pl-u11 size=lg:pl-u10", 10, { around: [size("lg"), size("md")] }, 1),
  c("a mode declared later", "size=lg:pl-u11 compact:pl-u10", 10, { around: [size("lg"), compact] }, 1),
  // ---- group 5: data, aria
  c("data- after modes", "compact:pl-u11 data-state=open:pl-u10", 10, { around: [compact], attrs: state }, 1),
  c("aria- after data-", "data-state=open:pl-u11 aria-busy:pl-u10", 10, { attrs: `${state} ${busy}` }, 1),
  // ---- group 6: states
  c("state after aria-", "aria-busy:pl-u11 hover:pl-u10", 10, { attrs: busy, hover: true }, 2),
  c("state beats a breakpoint: hover: over lg:", "lg:pl-u11 hover:pl-u10", 10, { hover: true }, 2),
  c("state order: active: after hover:", "hover:pl-u11 active:pl-u10", 10, { active: true }, 7),
  c("state order: disabled: after hover:", "hover:pl-u11 disabled:pl-u10", 10, { hover: true, attrs: disabled }, 4),
  c("state order: disabled: after pressed:", "pressed:pl-u11 disabled:pl-u10", 10, { attrs: `${pressed} ${disabled}` }, 4),
  c("state order: disabled: after invalid:", "invalid:pl-u11 disabled:pl-u10", 10, { attrs: `${invalid} ${disabled}` }, 4),
  // ---- group 7: the visitor's settings
  c("setting after a state: reduced-motion: over disabled:", "disabled:pl-u11 reduced-motion:pl-u10", 10, { attrs: disabled, media: rm }, 5),
  c("forced-colors: after reduced-motion:", "reduced-motion:pl-u11 forced-colors:pl-u10", 10, { media: { ...rm, ...fc } }, 5),
  c("more-contrast: after forced-colors:", "forced-colors:pl-u11 more-contrast:pl-u10", 10, { media: { ...fc, ...mc } }, 1),
  c("more-contrast: after reduced-motion:", "reduced-motion:pl-u11 more-contrast:pl-u10", 10, { media: { ...rm, ...mc } }, 5),
  // ---- group- beside the element's own
  c("group-hover: after hover:", "hover:pl-u11 group-hover:pl-u10", 10, { around: ["data-df-group"], hover: true }, 2),
  c("group-hover: before active:", "group-hover:pl-u11 active:pl-u10", 10, { around: ["data-df-group"], active: true }, 7),
  c("group-data- after data-", "data-state=open:pl-u11 group-data-state=open:pl-u10", 10, { around: [`data-df-group ${state}`], attrs: state }, 1),
  c("group-data- after aria-", "aria-busy:pl-u11 group-data-state=open:pl-u10", 10, { around: [`data-df-group ${state}`], attrs: busy }, 1),
  c("group-data- before hover:", "group-data-state=open:pl-u11 hover:pl-u10", 10, { around: [`data-df-group ${state}`], hover: true }, 2),
  c("group-aria- after aria-", "aria-busy:pl-u11 group-aria-busy:pl-u10", 10, { around: [`data-df-group ${busy}`], attrs: busy }, 1),
  c("group-aria- before a state", "group-aria-busy:pl-u11 hover:pl-u10", 10, { around: [`data-df-group ${busy}`], hover: true }, 2),
  // ---- focus-visible among the states
  c("focus-visible: beats the part's base rule", "focus-visible:pl-u10", 10, { focus: true }, 1),
  c("state order: focus-visible: after hover:", "hover:pl-u11 focus-visible:pl-u10", 10, { focus: true, hover: true }, 2),
  c("state order: active: after focus-visible:", "focus-visible:pl-u11 active:pl-u10", 10, { focus: true, active: true }, 7),
  // ---- print against a direction and a container
  c("ltr: after print:", "print:pl-u11 ltr:pl-u10", 10, { media: { media: "print" } }, 1),
  c("container against print:", "print:pl-u11 @card/md:pl-u10", 10, { media: { media: "print" }, containers: ["card"] }, 1),
  // ---- a mode prefix on a part with a dark value
  c("light: the part's own colour, dark: does not hold", "dark:bg-ink", "paint", {}, "paint", "dark:bg-ink"),
  c("dark attribute: dark: beats the part's dark value", "dark:bg-ink", "ink", { around: DARK }, "paint-dark"),
  c("dark by the visitor's setting: dark: beats the part's dark value", "dark:bg-ink", "ink", { media: { colorScheme: "dark" } }, "paint-dark"),
  c("a plain class on a part with a dark value", "bg-ink", "ink", { around: DARK }, "paint-dark"),
];

const PREFIX = "df-";
const html = (value: string): string => value.replace(/&/g, "&amp;");
function markup(s: Sheet, at: Situation, tag: string, classes: string): string {
  const inner = `<${tag} class="${html(classes)}" ${at.attrs ?? ""}${at.focus && tag === "div" ? ' tabindex="0"' : ""} data-subject>x</${tag}>`;
  const held = (at.containers ?? []).reduceRight((body, n) => `<div class="${s.anchors[n]!}" style="width:700px">${body}</div>`, inner);
  return (at.around ?? []).reduceRight((body, attrs) => `<div ${attrs}>${body}</div>`, held);
}

/** Reads the subject of `body` under the situation's browser settings and pointer; `undefined` when the engine does not take an emulation. */
async function read(page: Page, s: Sheet, at: Situation, body: string, property: "paddingLeft" | "paddingRight" | "backgroundColor"): Promise<string | undefined> {
  const m = at.media ?? {};
  await page.mouse.up();
  await page.mouse.move(0, 0);
  await page.setViewportSize({ width: at.width ?? 1280, height: 720 });
  await page.emulateMedia({ media: m.media ?? "screen", reducedMotion: m.reducedMotion ?? "no-preference", forcedColors: m.forcedColors ?? "none", contrast: m.contrast ?? "no-preference", colorScheme: m.colorScheme ?? "light" });
  await page.evaluate((h) => { document.body.innerHTML = h; }, body);
  const asked = [...(m.media ? [m.media] : []), ...(m.reducedMotion ? ["(prefers-reduced-motion: reduce)"] : []), ...(m.forcedColors ? ["(forced-colors: active)"] : []), ...(m.contrast ? ["(prefers-contrast: more)"] : []), ...(m.colorScheme ? ["(prefers-color-scheme: dark)"] : [])];
  if (!(await page.evaluate((qs) => qs.every((q) => matchMedia(q).matches), asked))) return undefined;
  const subject = page.locator("[data-subject]");
  // focus as from the keyboard, before the pointer; an engine where a press takes focus-visible away (WebKit) is focused again after it
  const focus = async (): Promise<void> => {
    if (!at.focus || (await subject.evaluate((el) => el.matches(":focus-visible")))) return;
    await page.keyboard.press("Shift");
    await subject.evaluate((el) => { (el as HTMLElement).blur(); (el as HTMLElement).focus({ focusVisible: true } as FocusOptions); });
  };
  await focus();
  if (at.hover || at.active) {
    await subject.hover();
    if (at.active) await page.mouse.down();
    expect(await subject.evaluate((el, q) => el.matches(q), at.active ? ":hover:active" : ":hover")).toBe(true);
  }
  await focus();
  if (at.focus) expect(await subject.evaluate((el) => el.matches(":focus-visible"))).toBe(true);
  if (at.hover || at.active) expect(await subject.evaluate((el, q) => el.matches(q), at.active ? ":hover:active" : ":hover")).toBe(true);
  return subject.evaluate((el, p) => getComputedStyle(el)[p], property);
}

interface Row { name: string; want: string; got: string }
/** Runs `cases` on a sheet in one engine: per case the two class orders, each class alone and the part alone. Returns the rows and every wrong reading, with its markup. */
async function run(engine: Engine, s: Sheet, sheet: string, cases: readonly Case[]): Promise<{ rows: Row[]; wrong: string[] }> {
  return withPage(engine, `<!doctype html><html><head><meta charset="utf-8"><style>${sheet}</style></head><body></body></html>`, async (page) => {
    const refs: Record<string, string> = {};
    for (const [name, at, tag, classes] of [["ink", {}, "div", `${PREFIX}bg-ink`], ["paint", {}, "button", s.partClass], ["paint-dark", { around: DARK }, "button", s.partClass]] as const)
      refs[name] = (await read(page, s, at, markup(s, at, tag, classes), "backgroundColor"))!;
    expect(new Set(Object.values(refs)).size, JSON.stringify(refs)).toBe(3);
    const value = (w: Case["want"]): string => (typeof w === "number" ? `${w}px` : refs[w]!);
    const rows: Row[] = [], wrong: string[] = [];
    for (const k of cases) {
      const at = k.at ?? {};
      const property = typeof k.want === "number" ? (k.property ?? "paddingLeft") : "backgroundColor";
      const names = k.classes.map((x) => PREFIX + x);
      const got = new Set<string>();
      let skipped = false;
      const check = async (what: string, tag: string, classes: string, want: string): Promise<void> => {
        const body = markup(s, at, tag, classes);
        const is = await read(page, s, at, body, property);
        if (is === undefined) { skipped = true; return; }
        if (what === "case") got.add(is);
        if (is !== want) wrong.push(`${k.name} [${what}]: ${property} is ${is}, expected ${want}\n  markup: ${body}\n  settings: ${JSON.stringify({ width: at.width, media: at.media, focus: at.focus, hover: at.hover, active: at.active })}`);
      };
      for (const order of [names, [...names].reverse()]) await check("case", "button", [s.partClass, ...order].join(" "), value(k.want));
      // each class alone on a plain element holds in this situation (a class that loses is not one that never applied)
      for (const [i, n] of names.entries()) {
        const own = /-u(\d+)$/.exec(n);
        const nothing = property !== "backgroundColor" ? "0px" : "rgba(0, 0, 0, 0)";
        await check(`${n} alone`, "div", n, k.alone?.[k.classes[i]!] !== undefined ? value(k.alone[k.classes[i]!]!) : k.off?.includes(k.classes[i]!) ? nothing : own ? `${own[1]}px` : refs["ink"]!);
      }
      if (k.part !== undefined) await check("part alone", "button", s.partClass, value(k.part));
      rows.push({ name: k.name, want: value(k.want), got: skipped ? "not run" : [...got].join(" / ") });
    }
    return { rows, wrong };
  });
}

const results = new Map<Engine, Row[]>();
// Firefox hangs on the machine this is worked on: `REFRACT_ENGINES=chromium,webkit` leaves it out there
const asked = process.env["REFRACT_ENGINES"]?.split(",");
const unknown = asked?.filter((e) => !(ENGINES as readonly string[]).includes(e)) ?? [];
if (unknown.length > 0 || asked?.length === 0) throw new Error(`REFRACT_ENGINES names ${unknown.join(", ")}: use ${ENGINES.join(", ")}`);
const engines = ENGINES.filter((e) => asked?.includes(e) ?? true);

afterAll(() => {
  if (!process.env["REFRACT_TABLE"]) return;
  const first = results.values().next().value ?? [];
  process.stdout.write([`case | expected | ${ENGINES.join(" | ")}`, ...first.map((r, i) => `${r.name} | ${r.want} | ${ENGINES.map((e) => results.get(e)?.[i]?.got ?? "not run").join(" | ")}`)].join("\n") + "\n");
});

describe("utilities and parts interleave by state band", () => {
  it("every class a case names is one the theme builds", async () => {
    const s = await sheetOf();
    const made = new Set(s.model.rules.filter((r) => r.owner.kind === "utility").map((r) => r.owner.name));
    expect([...new Set(CASES.flatMap((k) => k.classes.map((x) => PREFIX + x)))].filter((n) => !made.has(n))).toEqual([]);
  });

  describe.each(engines)("%s", (engine) => {
    it("the expected class or part rule wins, whatever the order in the class attribute", async () => {
      const s = await sheetOf();
      const { rows, wrong } = await run(engine, s, s.css, CASES);
      results.set(engine, rows);
      expect(wrong.join("\n")).toBe("");
      // a setting the engine does not emulate leaves a case unread: none does today, so a new one is a failure and not a quiet gap
      expect(rows.filter((x) => x.got === "not run").map((x) => x.name)).toEqual([]);
    });

    it("a utility moved to another layer is caught", async () => {
      const s = await sheetOf();
      const from = "@layer refract.base.utilities {";
      expect(s.css).toContain(from);
      const pick = CASES.filter((k) => k.name === "base: class beats the part's base rule" || k.name === "base: class loses to the part's hover");
      // below the parts: the class loses to the base rule it should beat
      const below = await run(engine, s, s.css.replace(from, "@layer refract.reset {"), pick);
      expect(below.wrong.join("\n")).toMatch(/base rule \[case\]: paddingLeft is 1px, expected 10px/);
      // above every band: the class beats the hover it should lose to
      const above = await run(engine, s, s.css.replace(from, "@layer refract.env.utilities {"), pick);
      expect(above.wrong.join("\n")).toMatch(/part's hover \[case\]: paddingLeft is 10px, expected 2px/);
    });
  });
});
