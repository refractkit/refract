// M1.T6.S16: the "layers" form of the conformance suite (ADR 0010 decision 10): `layersConformance({ adapter, run })` builds a theme with a CSS-printing adapter, makes a page per fixture and emulation, and compares the engine's computed styles per element
// with the model's winners: every part in the contexts the model names (the defaults; an axis value; a state; an axis with a state; two states; a mode; a mode with an axis, a state or another mode; modes nested; a mode on an island's own element;
// an OS-bound mode with and without an attribute; reduced motion and forced colors; a viewport width below and at each edge of an `at` rule; a container size below and at each edge; a `has` descendant with and without the facts), each part inside its root and its `requires` ancestors, each island scope, and the global elements.
// The oracle is the model query (`resolve()` of `@refractkit/core/query`), never the adapter's own print: a wrong adapter cannot agree with itself.
// The browser is not here: the caller passes `run`, a function from a page to computed styles (`LayersRunner`), which only drives a browser (`./in-page.ts` holds what is evaluated in the page). `./playwright` has one for Chromium, Firefox and WebKit.
// The markup comes from the build's manifest (class names, attribute names), as an app would write it.
// A theme with utilities is also read with one utility class on the part, one per condition that is a state or a visitor's setting: it wins over the part's rules of its own band and lower, and loses to the later ones (`refract.<band>.utilities`,
// and `refract.env.utilities` above every band), alone and beside each of the part's states and settings. The class is the model's name for it.
import { defineAdapter, isA11yEnv } from "@refractkit/core/adapter";
import { ABOVE_LEVEL, aboveLevel, capabilityFaults, watchReports } from "./codes.js";
import type { Core, Expr, Rule, ThemeModel } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { entries, resolve, uncovered, valueAt } from "@refractkit/core/query";
import type { PartContext } from "@refractkit/core/query";
import Color from "colorjs.io";
import { colourDiffers } from "./compare.js";
import type { AdapterUnderTest } from "./compare.js";
import { layersFixtures } from "./layers-fixtures.js";

/** What a page emulates before it is read: the OS settings an OS-bound mode and `env` rules follow. */
export interface Emulate {
  colorScheme?: "light" | "dark";
  reducedMotion?: "reduce" | "no-preference";
  contrast?: "more" | "no-preference";
  /** The viewport's width in px (`at` rules); absent: `DEFAULT_WIDTH`. */
  viewportWidth?: number;
  /** `forced-colors: active`, where the engine can emulate it (a runner that cannot says so in its readings, `skip`). */
  forcedColors?: "active";
}
/** The width of a page's viewport when a probe sets none: what the oracle's `width` is for every probe, so an `at` rule reads the same on both sides. */
export const DEFAULT_WIDTH = 1280;
/** The inline size a container is given when a probe does not vary it: wide, so a `min` rule holds. */
const DEFAULT_CONTAINER = 1000;
export type Interaction = "hover" | "active" | "focus";
/** One element to read: its id (`data-lc` in the page), what to compare, and how to reach the states that are not an attribute. */
export interface LayersProbe {
  id: string;
  /** What the probe is, for a failure line. */
  label: string;
  /** The part (`button.root`), or `globals.<tag>`, the island it sits in, and the context, as a failure reports them. */
  part: string;
  scope?: string;
  context: Record<string, unknown>;
  /** The interactions to apply, in order (hover, a pressed mouse, then focus: a press clears focus-visible in WebKit, so focus comes last), each on the element that carries it. */
  interact?: { id: string; kind: Interaction }[];
  /** camelCase property to the CSS literal the model says it computes to. */
  props: Readonly<Record<string, string>>;
  /** camelCase property to its value kind (`color`, `length`, ...): a colour is compared within the token form's tolerance. */
  kinds: Readonly<Record<string, string>>;
  /** A longhand read from a shorthand's literal that another winner overrode: `{ fontSize: ["font", "12px/1 serif"] }`. The longhand is in `props` and `kinds` too. */
  via?: Readonly<Record<string, readonly [string, string]>>;
  /** Elements (`data-lc` ids) whose content inline size must be `width` px before the probe is read: the holder or anchor of a container. A runner that finds another size (`contentWidthInPage`) reports the probe `unreached`, naming the size, as it does for a viewport it could not set. */
  sized?: readonly { id: string; name: string; width: number }[];
}
export interface LayersPage {
  /** A whole HTML document: the printed CSS in a style element, the markup of every probe. */
  html: string;
  probes: readonly LayersProbe[];
  emulate?: Emulate;
}
/** What the engine computed for one property of one probe, and what it computes for the literal on a bare sibling (`want`); `taken` is false when the engine dropped the literal as invalid. */
export interface LayersReading {
  prop: string;
  got: string;
  want: string;
  taken: boolean;
  /** Set when the reading cannot be compared in this page (a size the layout decides): counted under this reason, not compared. */
  skip?: string;
  /** On the first reading of a probe: how many infinite animations the page cancelled before reading (counted in the report). */
  cancelled?: number;
}
export interface LayersObservation extends LayersReading {
  id: string;
  /** False when a state could not be reached in this engine; `unreached` says which. A run that cannot reach a state fails. */
  forced?: boolean;
  unreached?: string;
}
/** The browser half: renders `page.html` under `page.emulate`, reaches each probe's states, and returns `readProbeInPage` (`./in-page.ts`) for each probe. */
export type LayersRunner = (page: LayersPage) => Promise<readonly LayersObservation[]>;

export interface LayersFixture {
  name: string;
  theme: Record<string, unknown>;
  /** Island children of the theme (`route: "island"`): `{ name, theme }`, the theme a child theme with `extends`. Their parts are read inside the island's attribute against the child as its own root. */
  islands?: readonly { name: string; theme: Record<string, unknown> }[];
  prefix?: string;
  /** A cap for a run on a large theme: at most this many contexts per part, evenly spread over the part's list (the default context first); the rest is counted as skipped. Default: all. */
  cellsPerPart?: number;
  /** Parts to read (`button.root`); default: every part the manifest lists. */
  parts?: readonly string[];
  /** Divergences the adapter's record states (a known gap): a failure that equals one of these (scope, part, context, property and the observed value) is reported under `known`, not as a failure. One that no longer happens fails: remove it. */
  known?: readonly KnownDivergence[];
}
export interface KnownDivergence {
  /** The island the probe sits in; absent: the root theme. */
  scope?: string;
  part: string;
  /** The probe's context exactly as the failure reports it. */
  context: Readonly<Record<string, unknown>>;
  property: string;
  /** What the engine computes (pinned: a different wrong value is a failure). */
  got: string;
  why: string;
}
export interface LayersOptions {
  adapter: AdapterUnderTest;
  /** Extra keys on the adapter's config instance. */
  instance?: Record<string, unknown>;
  /** Default: the suite's own (`layersFixtures()`: the golden with its island and the component fixtures). */
  fixtures?: readonly LayersFixture[];
  run: LayersRunner;
  /** The most probes on one page (default 1000): reading a probe recalculates the page's style, so a page of tens of thousands is quadratic. */
  pageSize?: number;
}
export interface LayersFailure {
  fixture: string;
  scope?: string;
  part: string;
  context: Record<string, unknown>;
  probe: string;
  prop?: string;
  /** What the engine computed. */
  got?: string;
  message: string;
}
export interface LayersReport {
  failures: LayersFailure[];
  /** The failures a fixture lists as `known`, with the reason. */
  known: { line: string; why: string }[];
  /** `pages`, `probes`, `checks` (a property of an element compared), and `skipped:<why>` counts. */
  counts: Record<string, number>;
  /** What was not compared, and why. */
  skipped: string[];
}
export const layerLines = (r: LayersReport): string[] => r.failures.map((f) => `${f.fixture} ${f.probe}${f.prop ? ` ${f.prop}` : ""}: ${f.message}`);

interface ManifestPart { className: string; element?: string; instance?: string | null; requires?: { within?: string; has?: string }; styles?: { states?: string[]; properties?: Record<string, unknown> } }
interface Manifest {
  components?: Record<string, { parts: Record<string, ManifestPart>; axes?: Record<string, { attribute: string; values: string[]; default: string; parts: string[] }>; containers?: Record<string, string[]> }>;
  /** The containers by name: the anchor class that establishes one on hand-written markup. */
  containers?: Record<string, { anchor: string }>;
  scopes?: Record<string, { attributes: Record<string, string> }>;
}

/** States an attribute can force; the others are reached by the engine's own interaction. Anything else is skipped and counted. Keys are the model's names. */
const ATTR_STATES: Record<string, string> = { pressed: 'aria-pressed="true"', disabled: 'aria-disabled="true"', checked: 'aria-checked="true"', selected: 'aria-selected="true"', expanded: 'aria-expanded="true"', current: 'aria-current="true"', busy: 'aria-busy="true"' };
const INTERACT: Record<string, Interaction> = { hover: "hover", active: "active", focusVisible: "focus", focus: "focus" };
const NATIVE_DISABLED = new Set(["button", "input", "select", "textarea", "fieldset"]);
const VOID = new Set(["img", "input", "br", "hr"]);
/** The manifest spells a state in kebab case (`focus-visible`), the model in camel case (`focusVisible`). */
const camel = (s: string): string => s.replace(/-([a-z])/g, (_m, c: string) => c.toUpperCase());
/** Shorthands that the model keeps as winners beside the longhands that override them, with the longhands they set (the `kind` is how a value is compared). Not a name prefix: `flexDirection` is not a longhand of `flex`. */
const SHORTHANDS: Record<string, { name: string; kind: string }[]> = {
  flex: ["flexGrow", "flexShrink", "flexBasis"].map((name) => ({ name, kind: "other" })),
  font: ["fontStyle", "fontWeight", "fontStretch", "fontSize", "lineHeight", "fontFamily"].map((name) => ({ name, kind: "other" })),
  border: ["Top", "Right", "Bottom", "Left"].flatMap((s) => ["Width", "Style", "Color"].map((p) => ({ name: `border${s}${p}`, kind: p === "Color" ? "color" : "other" }))),
  background: [{ name: "backgroundColor", kind: "color" }, ...["backgroundImage", "backgroundRepeat", "backgroundSize", "backgroundPosition"].map((name) => ({ name, kind: "other" }))],
  gap: ["rowGap", "columnGap"].map((name) => ({ name, kind: "other" })),
  transition: ["transitionProperty", "transitionDuration", "transitionTimingFunction", "transitionDelay"].map((name) => ({ name, kind: "other" })),
};
/** The properties the engine forces under `forced-colors: active` (colours, shadows): read on a probe and on its bare sibling they agree whatever was printed. */
const FORCED_COLOURS = /^color$|Color$|^(boxShadow|textShadow|fill|stroke)$/;
const px = (n: number): string => `${Math.round(n * 1e4) / 1e4}px`;

/** The visitor's settings a utility class can be under, each with what the page emulates for it. */
const SETTINGS: Record<string, Emulate> = { "reduced-motion": { reducedMotion: "reduce" }, "forced-colors": { forcedColors: "active" }, "more-contrast": { contrast: "more" } };
const BANDS = ["base", "interactive", "selected", "invalid-disabled"];
/** Where a rule's layer stands: its band, and a visitor's setting above every band. */
const rankOf = (r: { band: string }, condition: Rule["condition"]): number => (isA11yEnv(condition) ? BANDS.length : BANDS.indexOf(r.band));
/** Whether two spellings are one computed value: a `rem` is 16px on these pages, and a colour may be written two ways. */
function sameValue(a: string, b: string): boolean {
  const px16 = (x: string): string => x.replace(/(-?\d*\.?\d+)rem\b/g, (_m, n: string) => `${Number(n) * 16}px`).replace(/^0px$/, "0");
  if (px16(a) === px16(b)) return true;
  try { return colourDiffers(new Color(a), b) === undefined; } catch { return false; }
}
/** Every literal an expression of a part or a utility can spell: a literal, or a token in each mode value and at each breakpoint. What cannot be spelled is left out. */
function spellings(model: ThemeModel, core: Core, expr: Expr, property: string): string[] {
  const of = (v: unknown): string[] => { const lit = v === undefined ? undefined : spellOf(core, v, property, model.context.rootSize); return lit === undefined ? [] : [lit]; };
  if (expr.kind === "literal") return of(expr.value);
  if (expr.kind !== "ref") return [];
  const modes: Record<string, string | boolean>[] = [{}, ...Object.entries(model.context.modes).flatMap(([m, info]): Record<string, string | boolean>[] => (info.kind === "values" ? [...info.values].map((v) => ({ [m]: String(v) })) : [{ [m]: true }]))];
  const widths = [DEFAULT_WIDTH, 1, ...model.context.breakpoints.map((b) => b.px)];
  return [...new Set(modes.flatMap((m) => widths.flatMap((width) => of(valueAt(model, expr.path, m, { width })))))];
}
/** A rule's band as a failure names it. */
const bandName = (band: string, condition: Rule["condition"]): string => (isA11yEnv(condition) ? "a visitor's setting, above every band" : `${band} band`);

/** The utility's states and setting, when its condition is only those; undefined for a condition the pages do not set up. */
function utilityNeeds(condition: Rule["condition"]): { states: readonly string[]; setting?: string } | undefined {
  const { state, env, ...rest } = condition;
  if (Object.keys(rest).length > 0 || (state !== undefined && (state.any !== undefined || state.not !== undefined))) return undefined;
  if (env !== undefined && (env.length !== 1 || typeof env[0] !== "string" || SETTINGS[env[0]] === undefined)) return undefined;
  return { states: state?.all ?? [], ...(env !== undefined && { setting: env[0] as string }) };
}

/** Whether a utility rule's class is a mixin's: one class of several rules, where any other has one. */
const ofMixin = (r: Rule): boolean => r.owner.path === "utilities.mixins";
/** The declarations a utility class gives under these states and settings, the later rule of a mixin's class over the earlier: by layer, then by the order of the utility rules. */
function classGives(model: ThemeModel, u: Rule, states: readonly string[], settings: readonly string[]): { rule: Rule; d: Rule["declarations"][number] }[] {
  if (!ofMixin(u)) return u.declarations.map((d) => ({ rule: u, d }));
  const on = new Set([...states, ...(states.includes("active") ? ["hover"] : [])]);
  const holds = (r: Rule): boolean => {
    const needs = utilityNeeds(r.condition);
    return needs !== undefined && needs.states.every((s) => on.has(s)) && (needs.setting === undefined || settings.includes(needs.setting));
  };
  const won = new Map<string, { rule: Rule; d: Rule["declarations"][number] }>();
  for (const rule of model.rules.filter((r) => r.owner.kind === "utility" && r.owner.name === u.owner.name && holds(r)).sort((a, b) => rankOf(a, a.condition) - rankOf(b, b.condition) || a.order - b.order)) for (const d of rule.declarations) won.set(d.property, { rule, d });
  return [...won.values()];
}

/** A model value as CSS text; a structured value (a shadow) is spelled by `spellShadow`. A time is held in ms: a number on a duration or a delay is milliseconds. */
function spellOf(core: Core, v: unknown, property: string, rootSize = 16): string | undefined {
  const x = v as { kind: string; value?: unknown; unit?: string; text?: string; fluid?: { max: number; from: number; to: number; follow?: string } };
  if (x.kind === "length" && typeof x.value === "number" && x.fluid !== undefined) {
    // a length that grows with the width: the line between its two ends, which the browser works out at the width of the page
    const { max, from, to, follow } = x.fluid;
    const [unit, k] = [x.unit ?? "px", x.unit === "rem" ? rootSize : 1];
    const slope = ((max - x.value) * k) / (to - from);
    return `clamp(${Math.min(x.value, max)}${unit}, ${x.value - (slope * from) / k}${unit} + ${slope * 100}${follow === "container" ? "cqi" : "vw"}, ${Math.max(x.value, max)}${unit})`;
  }
  if (x.kind === "length" && typeof x.value === "number") return `${x.value}${x.unit ?? ""}`;
  if (x.kind === "number" && typeof x.value === "number") return /(Duration|Delay)$/.test(property) ? `${x.value}ms` : String(x.value);
  if (x.kind === "string" && typeof x.value === "string") return x.value;
  if (x.kind === "css" && typeof x.text === "string") return x.text;
  if (x.kind === "color") return core.spell(x.value as never, "oklch");
  if (x.kind === "shadow" && Array.isArray(x.value)) {
    const field = (f: unknown, length: boolean): string | undefined => {
      const y = f as { kind: string; value?: unknown } | undefined;
      if (y === undefined) return undefined;
      return length && y.kind === "number" && typeof y.value === "number" ? px(y.value) : spellOf(core, y, "boxShadow");
    };
    const layers = (x.value as Record<string, unknown>[]).map((l) => [l["inset"] === true || (l["inset"] as { value?: unknown } | undefined)?.value === true ? "inset" : undefined, field(l["offsetX"], true), field(l["offsetY"], true), field(l["blur"], true), field(l["spread"], true), field(l["color"], false)]);
    return layers.some((l) => [1, 2, 5].some((i) => l[i] === undefined)) ? undefined : layers.map((l) => l.filter((f) => f !== undefined).join(" ")).join(", ");
  }
  return undefined;
}
interface Field { kind: string; value?: unknown; path?: string }
/** A shadow: `[inset] offsetX offsetY blur spread color` per layer, joined with `, `; each field a literal or a reference read under `modes` at the viewport `width`. Undefined when a field cannot be read. */
function spellShadow(model: ThemeModel, core: Core, layers: readonly Record<string, Field>[], modes: Record<string, string | boolean>, width: number): string | undefined {
  const one = (f: Field | undefined, length: boolean): string | undefined | null => {
    if (f === undefined) return null;
    const v = f.kind === "ref" ? valueAt(model, f.path!, modes, { width }) : f.kind === "literal" ? (f.value as Field) : undefined;
    if (v === undefined) return undefined;
    if (length && v.kind === "number" && typeof v.value === "number") return px(v.value);
    return spellOf(core, v, "boxShadow", model.context.rootSize);
  };
  const out: string[] = [];
  for (const l of layers) {
    const fields = [one(l["offsetX"], true), one(l["offsetY"], true), one(l["blur"], true), one(l["spread"], true), one(l["color"], false)];
    if (fields.some((f) => f === undefined)) return undefined;
    const inset = l["inset"] !== undefined && (l["inset"] as { value?: { value?: unknown } }).value?.value === true ? ["inset"] : [];
    out.push([...inset, ...fields.filter((f): f is string => typeof f === "string")].join(" "));
  }
  return out.join(", ");
}

interface Built { css: string; model: ThemeModel; core: Core; prefix: string; manifest: Manifest; errors: string[] }
/** One build with the adapter under test and a spy beside it that keeps the root model and core. */
async function buildOne(adapter: AdapterUnderTest, instance: Record<string, unknown>, theme: Record<string, unknown>, prefix: string, themes?: readonly Record<string, unknown>[]): Promise<Built> {
  let kept: { model: ThemeModel; core: Core } | undefined;
  const spy = defineAdapter({ name: "layers-spy", api: 2, capabilities: { kinds: adapter.capabilities.kinds, cascade: "tokens" }, print: (model, core, ctx) => { if (ctx.brand === undefined) kept = { model, core }; return []; } });
  const r = await build(theme as never, { prefix, adapters: [{ use: adapter, ...instance }, { use: spy }], ...(themes !== undefined && { themes }) } as never);
  const errors = r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}: ${m.problem}`);
  const out = (r.outputs[adapter.name] ?? {}) as Record<string, string | Uint8Array>;
  const text = (k: string): string => (typeof out[k] === "string" ? (out[k] as string) : "");
  const names = Object.keys(out).filter((k) => k.endsWith(".css")).sort((a, b) => Number(b === "theme.css") - Number(a === "theme.css") || a.localeCompare(b));
  const files = (r as unknown as { files?: Record<string, unknown> }).files ?? {};
  const manifestText = files["manifest.json"];
  const manifest = (typeof manifestText === "string" ? JSON.parse(manifestText) : manifestText ?? {}) as Manifest;
  return { css: names.map(text).join("\n"), model: kept?.model as ThemeModel, core: kept?.core as Core, prefix, manifest, errors };
}

// ---- cells: the contexts a part is read in

/** One wrapper element above the part: the modes it carries (`on`/`off` for an on/off mode). `onScope`: the island's own element carries them. */
interface Level { modes: Record<string, string>; onScope?: boolean }
interface StateOn { on: string; name: string; native?: boolean }
/** What a `has` rule reads: a descendant part (qualified) with the facts it carries. */
interface HasFacts { part: string; axes?: Record<string, string>; states?: string[]; aria?: Record<string, string> }
interface Cell {
  levels: Level[];
  axes: Record<string, string>;
  states: StateOn[];
  emulate?: Emulate;
  /** The container sizes (px) this cell sets by name; the others of the part take the default. */
  containers?: Record<string, number>;
  /** A descendant the part holds (`has`). */
  has?: HasFacts;
  env?: string;
  /** An OS-bound mode with no attribute: the model takes the bound value. */
  os?: { mode: string; value: string };
  /** A utility class on the part; only its properties are compared. */
  utility?: Rule;
}
/** `markup[i]` is the markup of `probes[i]` (empty for the body probe, whose `data-lc` goes on the body element). */
interface Group { emulate: Emulate; markup: string[]; probes: LayersProbe[] }
type Counts = (why: string, n?: number) => void;

const keyOf = (e: Emulate | undefined): string => JSON.stringify(e ?? {});

interface Ctx { fixture: LayersFixture; report: LayersReport; ids: { n: number }; groups: Map<string, Group>; skip: Counts; /** Per utility probe and property: which rule should win and why, for a failure's message. */ whys: Map<string, Record<string, string>> }
const groupOf = (c: Ctx, e: Emulate | undefined): Group => {
  const k = keyOf(e);
  if (!c.groups.has(k)) c.groups.set(k, { emulate: e ?? {}, markup: [], probes: [] });
  return c.groups.get(k)!;
};

/** The probes of one built theme: markup and expected values, grouped by emulation. `scope` wraps every probe in an island's attributes; `truth` is the build the oracle reads (the island's own for an island). */
function probesOf(c: Ctx, b: Built, scope: { name: string; attrs: string } | undefined, truth: Built, utilities: boolean, rootClasses?: ReadonlySet<string>): void {
  const { model, core, prefix } = truth;
  const { fixture, report, skip } = c;
  const whenOf = new Map(core.values(model).map((e) => [e.path, e.when] as const));
  const modeAttr = (m: string): string => core.modeAttributeName(m, { prefix });
  const modes = Object.entries(model.context.modes).map(([name, info]) => ({
    name,
    onOff: info.kind !== "values",
    values: info.kind === "values" ? [...info.values].map(String) : ["on"],
    default: info.kind === "values" ? String(info.default) : "off",
    bind: (info as { bind?: Record<string, { feature: string; value: string }> }).bind,
  }));
  const modeValue = (m: string, v: string): string | boolean => (modes.find((x) => x.name === m)!.onOff ? v === "on" : v);
  const attrText = (m: string, v: string): string => `${modeAttr(m)}="${v === "on" ? "" : v === "off" ? "false" : v}"`;
  const foldModes = (levels: readonly Level[]): Record<string, string | boolean> => {
    const out: Record<string, string | boolean> = {};
    for (const l of levels) for (const [m, v] of Object.entries(l.modes)) out[m] = modeValue(m, v);
    return out;
  };
  const wrap = (inner: string, levels: readonly Level[]): string => {
    const own = levels.find((l) => l.onScope);
    const opens: string[] = [];
    if (scope) opens.push(`<div ${[scope.attrs, ...Object.entries(own?.modes ?? {}).map(([m, v]) => attrText(m, v))].join(" ")}>`);
    for (const l of levels.filter((x) => !x.onScope)) opens.push(`<div ${Object.entries(l.modes).map(([m, v]) => attrText(m, v)).join(" ")}>`);
    return opens.join("") + inner + "</div>".repeat(opens.length);
  };
  const seen = { dir: false, otherEnv: new Set<string>() };
  for (const r of model.rules) {
    const cond = r.condition as { env?: unknown[] };
    for (const e of cond.env ?? []) { if (typeof e !== "string") seen.dir = true; else if (e !== "reduced-motion" && e !== "forced-colors") seen.otherEnv.add(e); }
  }
  /** A range bound in px: a literal width (`700px`) or a breakpoint's name. */
  const bpPx = (b: string): number | undefined => { const m = /^(-?\d*\.?\d+)px$/.exec(b); return m ? Number(m[1]) : model.context.breakpoints.find((x) => x.name === b)?.px; };
  const containerSizes = (name: string): Record<string, number> => Object.fromEntries(Object.entries(model.context.containers.find((c) => c.name === name)?.sizes ?? {}).map(([n, l]) => { const v = l as { value: number; unit?: string }; return [n, v.unit === "rem" ? v.value * model.context.rootSize : v.value]; }));
  /** The widths that tell a range's edges apart: one below each edge and the first whole px at it or past it (the interval below the first, each inside, the last above). A fractional edge (700.5) takes whole px: a viewport and a box have no fractions to set. */
  const aroundEdges = (edges: Iterable<number>): number[] => [...new Set([...edges].filter((e) => e > 0).flatMap((e) => [Math.ceil(e) - 1, Math.ceil(e)]).filter((w) => w >= 1))].sort((a, b) => a - b);
  /** A width inside a range (the rule holds there): its lower edge, or one px under its upper edge. */
  const insideOf = (r: { min?: string; max?: string; only?: string }, bound: (b: string) => number | undefined, ladder: readonly number[]): number | undefined => {
    const lo = r.min !== undefined ? bound(r.min) : r.only !== undefined ? bound(r.only) : undefined;
    const hi = r.max !== undefined ? bound(r.max) : r.only !== undefined ? ladder.find((x) => x > (bound(r.only!) ?? Infinity)) : undefined;
    return lo !== undefined ? Math.ceil(lo) : hi !== undefined ? Math.max(1, Math.ceil(hi) - 1) : undefined;
  };
  const rangeEdges = (r: { min?: string; max?: string; only?: string }, bound: (b: string) => number | undefined, ladder: readonly number[]): number[] => {
    const out: number[] = [];
    for (const b of [r.min, r.max, r.only]) { const e = b === undefined ? undefined : bound(b); if (e !== undefined) out.push(e); }
    if (r.only !== undefined) { const e = bound(r.only); const up = e === undefined ? undefined : ladder.find((x) => x > e); if (up !== undefined) out.push(up); }
    return out;
  };

  for (const [cname, comp] of Object.entries(b.manifest.components ?? {})) {
    for (const [pname, part] of Object.entries(comp.parts)) {
      const qualified = `${cname}.${pname}`;
      if (fixture.parts !== undefined && !fixture.parts.includes(qualified)) continue;
      // a part that instances another component has no part of its own in the model (the parent's layer on the nested root): the oracle cannot name it
      if (typeof part.instance === "string") { skip("an instance part: the model holds the parent's layer on the nested root, not a part of this name"); continue; }
      // a rule the oracle does not model (`within` with `has`, a conditioned mixin entry; `uncovered()`): the model would say it holds or not by guess, so the part is not read
      try {
        const gaps = uncovered(model, qualified);
        if (gaps.length > 0) {
          const r = gaps[0]!.reason;
          skip(`a part with ${r.startsWith("a within") ? "a within read with has" : r.startsWith("a conditioned entry of mixin") ? "a conditioned mixin entry" : r.slice(0, 60)} (the oracle does not model it): not read`);
          continue;
        }
      } catch (e) {
        // only a part that prints nothing and that the model has no rules for is empty; any other throw is a manifest and model that disagree
        const printsNothing = Object.keys(part.styles?.properties ?? {}).length === 0 && (part.styles?.states ?? []).length === 0;
        if (/^no part|no part "/.test((e as Error).message) && printsNothing) { skip("an empty part (no rules in the model, nothing printed)"); continue; }
        report.failures.push({ fixture: fixture.name, ...(scope && { scope: scope.name }), part: qualified, context: {}, probe: qualified, message: `the manifest lists the part and the model query throws: ${(e as Error).message.split("\n")[0]}` });
        continue;
      }
      const within = part.requires?.within;
      if (part.requires !== undefined && Object.keys(part.requires).some((k) => k !== "within" && k !== "has")) { skip("a part requiring more than within or has"); continue; }
      // the elements above the part: its root, and the part its `requires.within` names
      const above: string[] = [];
      if (pname !== "root") above.push("root");
      if (within !== undefined && within !== "root" && within !== pname) above.push(within);
      if (above.some((a) => comp.parts[a] === undefined)) { skip("a part inside one the manifest does not list"); continue; }
      const chain = [...above, pname];
      // an axis that no element of the chain carries does not apply to the part
      const axes = Object.entries(comp.axes ?? {}).filter(([, info]) => info.parts.some((p) => chain.includes(p)));
      const axesOn = (set: Record<string, string>, partName: string): Record<string, string> => Object.fromEntries(Object.entries(set).filter(([a]) => axes.find(([n]) => n === a)![1].parts.includes(partName)));
      const vocab = new Set(model.context.vocabulary.states.map((s) => s.name));
      const statesOf = (partName: string): string[] => (comp.parts[partName]?.styles?.states ?? []).map(camel).filter((s) => { if (vocab.has(s)) return true; skip(`a state the model does not name (${s})`); return false; });
      const own = statesOf(pname);
      const ancestorStates: StateOn[] = above.flatMap((a) => statesOf(a).map((name) => ({ on: a, name })));
      const envs = [...new Set(model.rules.filter((r) => r.owner.kind === "part" && r.owner.path === `components.${cname}` && (r.part ?? "root") === pname).flatMap((r) => (r.condition as { env?: unknown[] }).env ?? []).filter((e): e is string => typeof e === "string"))];
      const nonDefault = modes.flatMap((m) => m.values.filter((v) => v !== m.default).map((v) => [m.name, v] as const));
      const axisValues = axes.flatMap(([a, info]) => info.values.filter((v) => v !== info.default).map((v) => [a, v] as const));
      const S = (name: string, native = false): StateOn => ({ on: pname, name, ...(native && { native }) });

      const cells: Cell[] = [{ levels: [], axes: {}, states: [] }];
      const add = (x: Partial<Cell>): void => { cells.push({ levels: [], axes: {}, states: [], ...x }); };
      for (const [a, v] of axisValues) add({ axes: { [a]: v } });
      for (const s of own) add({ states: [S(s)] });
      for (const s of ancestorStates) add({ states: [s] });
      for (const [a, v] of axisValues) for (const s of own) add({ axes: { [a]: v }, states: [S(s)] });
      for (let i = 0; i < own.length; i++) for (let j = i + 1; j < own.length; j++) add({ states: [S(own[i]!), S(own[j]!)] });
      if (own.includes("disabled") && NATIVE_DISABLED.has(part.element ?? "")) { add({ states: [S("disabled", true)] }); if (own.includes("hover")) add({ states: [S("disabled", true), S("hover")] }); }
      for (const [m, v] of nonDefault) {
        add({ levels: [{ modes: { [m]: v } }] });
        for (const [a, av] of axisValues) add({ levels: [{ modes: { [m]: v } }], axes: { [a]: av } });
        for (const s of own) add({ levels: [{ modes: { [m]: v } }], states: [S(s)] });
        if (scope) {
          // a mode on the island's own element: its tokens read the toggles of that element
          add({ levels: [{ modes: { [m]: v }, onScope: true }] });
          for (const [a, av] of axisValues) add({ levels: [{ modes: { [m]: v }, onScope: true }], axes: { [a]: av } });
        }
      }
      for (let i = 0; i < nonDefault.length; i++) for (let j = i + 1; j < nonDefault.length; j++) {
        const [m1, v1] = nonDefault[i]!, [m2, v2] = nonDefault[j]!;
        if (m1 === m2) { add({ levels: [{ modes: { [m1]: v1 } }, { modes: { [m2]: v2 } }] }); continue; } // nested: the inner one wins
        add({ levels: [{ modes: { [m1]: v1, [m2]: v2 } }] }); // two modes on one element
        // a token that varies by two modes prints a toggle expression over both: read it under an axis and a state too
        for (const [a, av] of axisValues) add({ levels: [{ modes: { [m1]: v1, [m2]: v2 } }], axes: { [a]: av } });
        for (const s of own) add({ levels: [{ modes: { [m1]: v1, [m2]: v2 } }], states: [S(s)] });
        add({ levels: [{ modes: { [m1]: v1 } }, { modes: { [m2]: v2 } }] }); // two modes, nested
        add({ levels: [{ modes: { [m2]: v2 } }, { modes: { [m1]: v1 } }] }); // and the other way round
        for (const s of own) for (const levels of [[{ modes: { [m1]: v1 } }, { modes: { [m2]: v2 } }], [{ modes: { [m2]: v2 } }, { modes: { [m1]: v1 } }]]) add({ levels, states: [S(s)] });
      }
      // the nearest attribute wins: a value outside, the default inside
      for (const m of modes) { const v = m.values.find((x) => x !== m.default); if (v !== undefined) add({ levels: [{ modes: { [m.name]: v } }, { modes: { [m.name]: m.default } }] }); }
      // an OS-bound mode: the OS value with no attribute, and an attribute against the OS (the attribute wins)
      for (const m of modes) for (const [v, bind] of Object.entries(m.bind ?? {})) {
        const emulate: Emulate | undefined = bind.feature === "prefers-color-scheme" && (bind.value === "dark" || bind.value === "light") ? { colorScheme: bind.value } : bind.feature === "prefers-contrast" && bind.value === "more" ? { contrast: "more" } : undefined;
        if (emulate === undefined) { skip(`a bind on ${bind.feature}: ${bind.value}, which the runner does not emulate`); continue; }
        const other = m.values.find((x) => x !== v);
        for (const ax of [undefined, ...axisValues]) {
          const axes = ax === undefined ? {} : { [ax[0]]: ax[1] };
          add({ emulate, os: { mode: m.name, value: v }, axes });
          if (other !== undefined) add({ emulate, levels: [{ modes: { [m.name]: other } }], axes });
        }
      }
      for (const e of envs) {
        if (e === "reduced-motion") add({ emulate: { reducedMotion: "reduce" }, env: e });
        else if (e === "forced-colors") add({ emulate: { forcedColors: "active" }, env: e });
        else skip(`env ${e}: not emulated`);
      }
      // utility classes: of each condition, the first class whose properties the part sets (else there is nothing to compare it with) and whose value no rule of the part spells (else the probe passes in any layer);
      // where the part has rules under a visitor's setting, a second one with a property none of them sets, so a class under a setting is also read against the states alone
      // a mixin's class has a rule per condition and is read whole: each of its conditions is one more probe
      const unreadable = new Set(utilities ? model.rules.flatMap((r) => (r.owner.kind === "utility" && ofMixin(r) && utilityNeeds(r.condition) === undefined ? [r.owner.name!] : [])) : []);
      if (unreadable.size > 0) skip("a mixin's class with a condition other than states or a visitor's setting: not read", unreadable.size);
      const classes = utilities ? model.rules.filter((r) => r.owner.kind === "utility" && r.declarations.length > 0 && !unreadable.has(r.owner.name!) && (rootClasses === undefined || rootClasses.has(r.owner.name!))) : [];
      const own_entries = classes.length === 0 ? [] : entries(model, qualified);
      const written = new Map<string, string[]>();
      const bySetting = new Set<string>();
      for (const e of own_entries) {
        const put = (property: string, x: Expr): void => {
          written.set(property, [...(written.get(property) ?? []), ...spellings(model, core, x, property)]);
          if (isA11yEnv(e.when)) bySetting.add(property);
        };
        for (const [property, x] of Object.entries(e.style)) put(property, x);
        for (const d of e.declarations) if ("varying" in d) for (const vc of d.varying.cells) if ("value" in vc) put(d.property, vc.value as Expr);
      }
      const shared = classes.filter((r) => r.declarations.every((d) => written.has(d.property)));
      if (classes.length > 0 && shared.length === 0) skip("a part no utility class shares a property with: no class is read on it");
      const chosen = new Map<string, Rule>(), alike = new Set<string>();
      for (const r of shared) {
        const key = JSON.stringify([r.condition, r.declarations.every((d) => bySetting.has(d.property)), ...(ofMixin(r) ? [r.owner.name] : [])]);
        if (chosen.has(key)) continue;
        const differs = r.declarations.every((d) => spellings(model, core, d.value, d.property).every((v) => !written.get(d.property)!.some((w) => sameValue(v, w))));
        if (differs) chosen.set(key, r);
        else alike.add(key);
      }
      const unread = [...alike].filter((k) => !chosen.has(k)).length;
      if (unread > 0) skip("a utility class whose every candidate value the part also sets for that property: it would read the same in any layer", unread);
      for (const u of chosen.values()) {
        const needs = utilityNeeds(u.condition);
        if (needs === undefined) { skip("a utility class under a condition other than states or a visitor's setting: not read"); continue; }
        const states = needs.states.map((s) => S(s));
        const settings = [needs.setting, ...envs.filter((e) => SETTINGS[e] !== undefined && e !== needs.setting)].filter((e): e is string => e !== undefined);
        const under = (list: readonly string[]): Partial<Cell> => (list.length === 0 ? {} : { emulate: Object.assign({}, ...list.map((e) => SETTINGS[e])) as Emulate, env: list.join("+") });
        const own0 = needs.setting === undefined ? [] : [needs.setting];
        add({ utility: u, states, ...under(own0) });
        for (const s of own) if (!needs.states.includes(s)) add({ utility: u, states: [...states, S(s)], ...under(own0) });
        for (const e of settings) if (e !== needs.setting) add({ utility: u, states, ...under([...own0, e]) });
      }
      // the rules of this part that read the viewport, a container or a descendant. An edge is read where the rest of the rule holds (its modes, states, axes, env and its other dimensions), so a wrong edge shows on one side of it;
      // a rule whose other conditions cannot be set up says so in a skip row
      const mine = model.rules.filter((r) => r.owner.kind === "part" && r.owner.path === `components.${cname}` && (r.part ?? "root") === pname);
      const bpLadder = model.context.breakpoints.map((b) => b.px).sort((a, b) => a - b);
      const seenCells = new Set<string>();
      const addOnce = (x: Partial<Cell>): void => { const k = JSON.stringify(x); if (!seenCells.has(k)) { seenCells.add(k); add(x); } };
      /** The cells' bases that make the rest of a rule hold: one per member of its `state.any`; or why it cannot. */
      const basesOf = (cond: { mode?: Record<string, string | true>; state?: { all?: readonly string[]; any?: readonly string[] }; axis?: Record<string, string>; env?: readonly unknown[]; aria?: unknown; data?: unknown; within?: unknown; pseudo?: unknown }): Partial<Cell>[] | string => {
        for (const k of ["aria", "data", "within", "pseudo"] as const) if (cond[k] !== undefined) return `a rule that also reads ${k}`;
        const lv: Record<string, string> = {};
        for (const [m, v] of Object.entries(cond.mode ?? {})) { if (!modes.some((x) => x.name === m)) return `a rule on a mode the model does not list (${m})`; lv[m] = v === true ? "on" : String(v); }
        const ax: Record<string, string> = {};
        for (const [a, v] of Object.entries(cond.axis ?? {})) { if (!axes.some(([n, info]) => n === a && info.values.includes(v))) return `a rule on an axis the part does not carry (${a})`; ax[a] = v; }
        const all = [...(cond.state?.all ?? [])].map(camel), any = [...(cond.state?.any ?? [])].map(camel);
        for (const st of [...all, ...any]) if (!vocab.has(st)) return `a rule on a state the model does not name (${st})`;
        const env = (cond.env ?? []);
        if (env.length > 1 || env.some((e) => e !== "reduced-motion" && e !== "forced-colors")) return `a rule on env ${JSON.stringify(env)}, which the runner does not emulate together with a width`;
        const envName = env[0] as string | undefined;
        return (any.length > 0 ? any.map((m) => [...all, m]) : [all]).map((names) => ({
          ...(Object.keys(lv).length > 0 && { levels: [{ modes: lv }] }),
          axes: ax,
          states: [...new Set(names)].map((n) => S(n)),
          ...(envName === "reduced-motion" && { emulate: { reducedMotion: "reduce" as const }, env: envName }),
          ...(envName === "forced-colors" && { emulate: { forcedColors: "active" as const }, env: envName }),
        }));
      };
      const withEmulate = (x: Partial<Cell>, e: Emulate): Partial<Cell> => ({ ...x, emulate: { ...x.emulate, ...e } });
      const hasFactsOf = (h: { part?: string; axis?: Record<string, string>; state?: { all?: readonly string[]; any?: readonly string[] }; aria?: Record<string, string> }): { facts: HasFacts[]; bare: HasFacts } => {
        const q = h.part === undefined ? `${cname}.root` : h.part.includes(".") ? h.part : `${cname}.${h.part}`;
        const all = h.state?.all ?? [], any = h.state?.any ?? [];
        const one = (states: readonly string[]): HasFacts => ({ part: q, ...(h.axis !== undefined && Object.keys(h.axis).length > 0 && { axes: { ...h.axis } }), ...(states.length > 0 && { states: [...states] }), ...(h.aria !== undefined && Object.keys(h.aria).length > 0 && { aria: { ...h.aria } }) });
        return { facts: (any.length > 0 ? any.map((m) => [...all, m]) : [all]).map(one), bare: { part: q } };
      };
      for (const r of mine) {
        const cond = r.condition as { at?: { min?: string; max?: string; only?: string }; container?: Record<string, { min?: string; max?: string; only?: string }>; has?: Parameters<typeof hasFactsOf>[0] } & Parameters<typeof basesOf>[0];
        if (cond.at === undefined && cond.container === undefined && cond.has === undefined) continue;
        const bases = basesOf(cond);
        if (typeof bases === "string") { skip(`${bases}: the edges of such a rule are not read (a wrong edge cannot be told apart where the rest of the rule is false)`); continue; }
        const containerOf = (n: string) => {
          const sizes = containerSizes(n), ladder = Object.values(sizes).sort((a, b) => a - b);
          return { bound: (b: string): number | undefined => sizes[b], ladder };
        };
        // where each dimension of the rule holds, so one dimension can vary with the others held
        const holdAt = cond.at === undefined ? undefined : insideOf(cond.at, bpPx, bpLadder);
        const holdContainers: Record<string, number> = {};
        for (const [n, rg] of Object.entries(cond.container ?? {})) { const { bound, ladder } = containerOf(n); const v = insideOf(rg, bound, ladder); if (v !== undefined) holdContainers[n] = v; }
        const hasList = cond.has === undefined ? undefined : hasFactsOf(cond.has);
        // a mode that picks the value inside the rule (`varying`: the toggle expression of a mode and `at` in one rule) is the rest of the rule too: each combination it lists is crossed with the edges
        const varyingModes = new Map<string, Record<string, string>>();
        for (const v of r.varying ?? []) for (const vc of v.cells) {
          const m = Object.fromEntries(Object.entries(vc.mode).filter(([k]) => modes.some((x) => x.name === k)).map(([k, x]) => [k, x === true ? "on" : String(x)]));
          if (Object.keys(m).length > 0) varyingModes.set(JSON.stringify(m), m);
        }
        const crossed: Partial<Cell>[] = [...bases, ...bases.flatMap((b0) => [...varyingModes.values()].map((m): Partial<Cell> => ({ ...b0, levels: [{ modes: { ...(b0.levels?.[0]?.modes ?? {}), ...m } }] })))];
        for (const base of crossed) {
          const held = (x: Partial<Cell>): Partial<Cell> => ({
            ...(holdAt !== undefined ? withEmulate(x, { viewportWidth: holdAt }) : x),
            ...(Object.keys(holdContainers).length > 0 && { containers: { ...holdContainers } }),
            ...(hasList !== undefined && { has: hasList.facts[0]! }),
          });
          if (cond.at !== undefined) for (const w of aroundEdges(rangeEdges(cond.at, bpPx, bpLadder))) addOnce(withEmulate(held(base), { viewportWidth: w }));
          for (const [n, rg] of Object.entries(cond.container ?? {})) {
            const { bound, ladder } = containerOf(n);
            for (const w of aroundEdges(rangeEdges(rg, bound, ladder))) addOnce({ ...held(base), containers: { ...holdContainers, [n]: w } });
          }
          if (hasList !== undefined) {
            // the descendant carries the facts the rule names (the rule holds), or is there without them (it does not)
            for (const facts of hasList.facts) addOnce({ ...held(base), has: facts });
            if (hasList.facts.some((f) => f.axes !== undefined || f.states !== undefined || f.aria !== undefined)) addOnce({ ...held(base), has: hasList.bare });
          }
        }
      }

      // a token the part's rules read that changes with the width (its own `at`, or one it reads: the `when` of `core.values()`): the default context below and at each edge, where the oracle reads it at that width
      const tokenEdges = new Set<number>();
      // a part var (`local`) is followed to what it reads: its declaration (`--<name>`) on any rule, the part's own or an ancestor's
      const seenLocal = new Set<string>();
      const readEdges = (e: Expr): void => core.walk(e, (x) => {
        if (x.kind === "local" && !seenLocal.has(x.path)) { seenLocal.add(x.path); for (const r of model.rules) for (const d of r.declarations) if (d.property === `--${x.path}`) readEdges(d.value); }
        if (x.kind === "ref") for (const w of whenOf.get(x.path) ?? []) if (w.condition.kind === "at") for (const b of [w.condition.min, w.condition.max]) if (b !== undefined) tokenEdges.add(b);
      });
      for (const r of mine) for (const d of r.declarations) readEdges(d.value);
      for (const w of aroundEdges(tokenEdges)) addOnce({ emulate: { viewportWidth: w } });
      const containerNames = [...new Set(mine.flatMap((r) => Object.keys(r.condition.container ?? {})))].sort();
      const reqHas = part.requires?.has === undefined ? undefined : part.requires.has.includes(".") ? part.requires.has : `${cname}.${part.requires.has}`;
      const cap = fixture.cellsPerPart;
      let picked = cells;
      if (cap !== undefined && cap >= 1 && cells.length > cap) {
        // the default context first; then the contexts that add something not read yet (each mode value, each OS binding, each axis value, each state, each pair of states, each emulation), in order; then the rest spread evenly up to the cap. The cover is kept even where it is larger than the cap.
        const keysOf = (x: Cell): string[] => {
          const k: string[] = [];
          for (const l of x.levels) for (const [m, v] of Object.entries(l.modes)) k.push(`mode ${m}=${v}${l.onScope ? " on the scope" : ""}`);
          if (x.os) k.push(`os ${x.os.mode}=${x.os.value}`);
          for (const [a, v] of Object.entries(x.axes)) k.push(`axis ${a}=${v}`);
          const st = x.states.map((t) => `${t.on}:${t.name}${t.native ? "(native)" : ""}`).sort();
          for (const t of st) k.push(`state ${t}`);
          if (st.length > 1) k.push(`states ${st.join("+")}`);
          if (x.emulate) k.push(`emulate ${JSON.stringify(x.emulate)}`);
          if (x.env) k.push(`env ${x.env}`);
          if (x.utility) k.push(`utility ${x.utility.owner.name}`);
          if (x.emulate?.viewportWidth !== undefined) k.push(`width ${x.emulate.viewportWidth}`);
          for (const [n, w] of Object.entries(x.containers ?? {})) k.push(`container ${n}=${w}`);
          if (x.has) k.push(`has ${JSON.stringify(x.has)}`);
          return k;
        };
        const seenKeys = new Set<string>(keysOf(cells[0]!));
        const take = new Set<number>([0]);
        cells.forEach((x, i) => { const fresh = keysOf(x).filter((k) => !seenKeys.has(k)); if (fresh.length > 0) { fresh.forEach((k) => seenKeys.add(k)); take.add(i); } });
        for (let k = 0; take.size < cap && k < cap; k++) take.add(Math.round((k * (cells.length - 1)) / Math.max(1, cap - 1)));
        picked = [...take].sort((x, y) => x - y).map((i) => cells[i]!);
      }
      if (picked.length < cells.length) skip(`contexts not read (cellsPerPart ${cap})`, cells.length - picked.length);
      for (const cell of picked) {
        const id = `${fixture.name}:${scope ? `${scope.name}:` : ""}${qualified}#${c.ids.n++}`;
        const context: Record<string, unknown> = {
          ...(cell.levels.length > 0 && { modes: cell.levels.map((l) => ({ ...l.modes, ...(l.onScope && { onScope: true }) })) }),
          ...(cell.os && { os: `${cell.os.mode}=${cell.os.value}` }),
          ...(Object.keys(cell.axes).length > 0 && { axes: cell.axes }),
          ...(cell.states.length > 0 && { states: cell.states.map((s) => `${s.on === pname ? "" : `${s.on}:`}${s.name}${s.native ? " (native)" : ""}`) }),
          ...(cell.emulate !== undefined && { emulate: cell.emulate }),
          ...(cell.env !== undefined && { env: cell.env }),
          ...(cell.containers !== undefined && { containers: cell.containers }),
          ...(cell.has !== undefined && { has: cell.has }),
          ...(cell.utility !== undefined && { utility: cell.utility.owner.name }),
        };
        const label = `${scope ? `[${scope.name}] ` : ""}${qualified} ${JSON.stringify(context)}`;
        // the elements: the root, its ancestors, the part; a state or an axis goes on the element it names
        const interact: { id: string; kind: Interaction }[] = [];
        let unknown = false;
        const elementId = (partName: string): string => (partName === pname ? id : `${id}/${partName}`);
        // containers: an element above the part that establishes the container takes the inline size; else an anchor element around the part does (the manifest names its class)
        const holderOf = (n: string): string | undefined => above.find((a) => comp.containers?.[a]?.includes(n));
        // one element that establishes two containers has one width: the names it holds that are not varied take the varied one's; two sizes asked of one element are not a probe
        const heldWidth = new Map<string, number>();
        let clash: string | undefined;
        for (const [n, w] of Object.entries(cell.containers ?? {})) { const h = holderOf(n); if (h === undefined) continue; if (heldWidth.has(h) && heldWidth.get(h) !== w) clash = h; heldWidth.set(h, w); }
        if (clash !== undefined) { skip(`one element establishes two containers that the probe reads at different sizes (${clash})`); continue; }
        const sizeOf: Record<string, number> = Object.fromEntries(containerNames.map((n) => { const h = holderOf(n); return [n, cell.containers?.[n] ?? (h === undefined ? undefined : heldWidth.get(h)) ?? DEFAULT_CONTAINER]; }));
        const styleOf: Record<string, string> = {};
        const anchors: string[] = [];
        /** The elements whose content inline size the page must hold at the size the probe asked for (a part's own width or an inline display would make it another). */
        const sized: { id: string; name: string; width: number }[] = [];
        let noAnchor: string | undefined;
        for (const [n, w] of Object.entries(sizeOf)) {
          const holder = holderOf(n);
          if (holder !== undefined) {
            if (styleOf[holder] === undefined) { styleOf[holder] = `width:${w}px;box-sizing:content-box;`; sized.push({ id: elementId(holder), name: n, width: w }); }
          } else if (b.manifest.containers?.[n]?.anchor !== undefined) {
            anchors.push(`<div class="${b.manifest.containers[n]!.anchor}" style="width:${w}px;box-sizing:content-box" data-lc="${id}/anchor-${n}">`);
            sized.push({ id: `${id}/anchor-${n}`, name: n, width: w });
          } else noAnchor = n;
        }
        if (noAnchor !== undefined) { skip(`a container with no anchor in the manifest (${noAnchor})`); continue; }
        // a descendant the part holds (`has`): the part of the rule, carrying what the rule names
        // a part whose rules all read a descendant (`requires.has`) is read with one in its base cells too
        const theHas: HasFacts | undefined = cell.has ?? (reqHas === undefined ? undefined : { part: reqHas });
        let hasHtml = "";
        if (theHas !== undefined) {
          const [hc, hp] = theHas.part.split(".") as [string, string];
          const hcomp = b.manifest.components?.[hc], hpart = hcomp?.parts[hp];
          if (hcomp === undefined || hpart === undefined || typeof hpart.instance === "string") { skip(`a has on a part the manifest does not list (${theHas.part})`); continue; }
          if ((theHas.states ?? []).some((st) => INTERACT[st] !== undefined)) { skip("a has on a pointer state (hover, active, focus): the empty descendant has no box a pointer can reach, and the pointer would be over the subject too"); continue; }
          const missing = Object.keys(theHas.axes ?? {}).find((a) => hcomp.axes?.[a]?.parts.includes(hp) !== true);
          if (missing !== undefined) { skip(`a has on an axis the descendant does not carry (${theHas.part} ${missing}): the attribute would never be on it`); continue; }
          if (VOID.has(comp.parts[pname]!.element ?? "")) { skip("a has on a part that cannot hold a descendant (a void element)"); continue; }
          const hid = `${id}/has`;
          const hattrs = Object.entries(theHas.axes ?? {}).map(([a, v]) => `${hcomp.axes?.[a]?.attribute ?? a}="${v}"`);
          for (const [k, v] of Object.entries(theHas.aria ?? {})) hattrs.push(`${k}="${v}"`);
          let focusable = false;
          for (const st of theHas.states ?? []) {
            const a = ATTR_STATES[st], k = INTERACT[st];
            if (a !== undefined) hattrs.push(a);
            else if (k !== undefined) { interact.push({ id: hid, kind: k }); focusable ||= k === "focus"; }
            else unknown = true;
          }
          hasHtml = `<${hpart.element ?? "div"} class="${hpart.className}" ${hattrs.join(" ")}${focusable ? ' tabindex="0"' : ""} data-lc="${hid}">${VOID.has(hpart.element ?? "") ? "" : "</" + (hpart.element ?? "div") + ">"}`;
        }
        const open = chain.map((partName) => {
          const p = comp.parts[partName]!;
          const attrs = Object.entries(axesOn(cell.axes, partName)).map(([a, v]) => `${axes.find(([n]) => n === a)![1].attribute}="${v}"`);
          for (const s of cell.states.filter((x) => x.on === partName)) {
            const a = ATTR_STATES[s.name], k = INTERACT[s.name];
            if (s.native) attrs.push("disabled");
            else if (a !== undefined) attrs.push(a);
            else if (k !== undefined) interact.push({ id: elementId(partName), kind: k });
            else unknown = true;
          }
          if (styleOf[partName] !== undefined) attrs.push(`style="${styleOf[partName]}"`);
          const classes = partName === pname && cell.utility !== undefined ? `${p.className} ${cell.utility.owner.name}` : p.className;
          return `<${p.element ?? "div"} class="${classes}" ${attrs.join(" ")}${cell.states.some((s) => s.on === partName && INTERACT[s.name] === "focus") ? ' tabindex="0"' : ""} data-lc="${elementId(partName)}">`;
        });
        if (unknown) { skip(`a state with no way to force it (${[...cell.states.map((s) => s.name), ...(theHas?.states ?? [])].join(", ")})`); continue; }
        const close = [...chain].reverse().map((partName) => `</${comp.parts[partName]!.element ?? "div"}>`);
        interact.sort((x, y) => ["hover", "active", "focus"].indexOf(x.kind) - ["hover", "active", "focus"].indexOf(y.kind));
        const html = wrap(anchors.join("") + open.join("") + (VOID.has(comp.parts[pname]!.element ?? "") ? "" : "x" + hasHtml) + close.join("") + "</div>".repeat(anchors.length), cell.levels); // one text node in the part, so it has a box a pointer can reach

        // the oracle
        const modesIn = { ...(cell.os && { [cell.os.mode]: modeValue(cell.os.mode, cell.os.value) }), ...foldModes(cell.levels) };
        const ctx: PartContext = {
          ...(Object.keys(modesIn).length > 0 && { modes: modesIn }),
          ...(Object.keys(axesOn(cell.axes, pname)).length > 0 && { axes: axesOn(cell.axes, pname) }),
          // a pressed element is a hovered one: the pointer that presses it is over it, so the engine holds `hover` with `active` and the oracle reads both
          ...(cell.states.some((s) => s.on === pname) && { states: [...new Set([...cell.states.filter((s) => s.on === pname).map((s) => s.name), ...(cell.states.some((s) => s.on === pname && s.name === "active") && vocab.has("hover") ? ["hover"] : [])])] }),
          ...(cell.env !== undefined && { env: cell.env.split("+") }),
          width: cell.emulate?.viewportWidth ?? DEFAULT_WIDTH,
          ...(Object.keys(sizeOf).length > 0 && { containers: sizeOf }),
          ...(theHas !== undefined && { has: [{ part: theHas.part, ...(theHas.axes && { axes: theHas.axes }), ...(theHas.states && { states: theHas.states }), ...(theHas.aria && { aria: theHas.aria }) }] }),
          ...(above.length > 0 && {
            ancestors: above.map((a) => ({
              part: `${cname}.${a}`,
              ...(Object.keys(axesOn(cell.axes, a)).length > 0 && { axes: axesOn(cell.axes, a) }),
              ...(cell.states.some((s) => s.on === a) && { states: cell.states.filter((s) => s.on === a).map((s) => s.name) }),
            })),
          }),
        };
        let resolved: ReturnType<typeof resolve>;
        try { resolved = resolve(model, qualified, ctx); } catch (e) { report.failures.push({ fixture: fixture.name, ...(scope && { scope: scope.name }), part: qualified, context, probe: label, message: `the model query threw: ${(e as Error).message}` }); continue; }
        const eff = { ...Object.fromEntries(modes.map((m) => [m.name, modeValue(m.name, m.default)])), ...modesIn } as Record<string, string | boolean>;
        const props: Record<string, string> = {}, kinds: Record<string, string> = {};
        const whys: Record<string, string> = {};
        // a utility class: only its properties; its value where its layer is not below the layer of the part's winner (an inherited value is below any class)
        if (cell.utility !== undefined) {
          const list = entries(model, qualified);
          resolved = classGives(model, cell.utility, ctx.states ?? [], cell.env?.split("+") ?? []).flatMap(({ rule: u, d }) => {
            const rank = rankOf(u, u.condition);
            const winner = resolved.find((r) => r.property === d.property);
            const entry = winner === undefined || winner.inherited ? undefined : list.find((e) => e.source === winner.source);
            const loses = entry !== undefined && rankOf(entry, entry.when) > rank;
            const against = entry === undefined ? "what the element has without a rule of the part" : `${entry.source} (${bandName(entry.band, entry.when)})`;
            const layer = isA11yEnv(u.condition) ? "refract.env.utilities" : `refract.${u.band}.utilities`;
            (whys[d.property] = `class ${u.owner.name} (${bandName(u.band, u.condition)}, ${layer}) must ${loses ? "lose to" : "beat"} ${against}; see "Utility classes" in the README of @refractkit/conformance`);
            if (loses) return [winner!];
            const value = d.value.kind === "literal" ? d.value.value : d.value.kind === "ref" ? valueAt(model, d.value.path, eff, { width: ctx.width ?? DEFAULT_WIDTH }) : undefined;
            if (value === undefined) { skip(`a utility value that is neither a literal nor a token (${d.property})`); return []; }
            return [{ property: d.property, value, source: u.source }];
          });
        }
        for (const r of resolved) {
          let lit = spellOf(core, r.value, r.property, model.context.rootSize);
          const v = r.value as { kind: string; expr?: { kind: string; valueKind?: string; layers?: Record<string, Field>[] } };
          if (lit === undefined && v.kind === "unresolved" && v.expr?.kind === "struct" && v.expr.valueKind === "shadow") lit = spellShadow(model, core, v.expr.layers ?? [], eff, ctx.width ?? DEFAULT_WIDTH);
          if (lit === undefined) { skip(`a value with no CSS spelling (${r.property}: ${v.kind === "unresolved" ? `unresolved ${v.expr?.kind ?? ""}` : v.kind})`); continue; }
          props[r.property] = lit;
          kinds[r.property] = v.kind;
        }
        // a shorthand winner (`border: 0`) that a longhand of the same part overrides no longer says what the element computes: it is not compared as itself, the longhands it still decides are read from its literal
        const via: Record<string, readonly [string, string]> = {};
        for (const [sh, longs] of Object.entries(SHORTHANDS)) {
          if (props[sh] === undefined || !longs.some((l) => props[l.name] !== undefined)) continue;
          const lit = props[sh]!;
          delete props[sh]; delete kinds[sh];
          c.report.counts["note:a shorthand winner overridden by a longhand: not compared as itself, its other longhands read"] = (c.report.counts["note:a shorthand winner overridden by a longhand: not compared as itself, its other longhands read"] ?? 0) + 1;
          for (const l of longs) if (props[l.name] === undefined) { props[l.name] = lit; kinds[l.name] = l.kind; via[l.name] = [sh, lit]; }
        }
        // under forced colors the engine sets the colour properties on both the probe and its bare sibling: they would agree whatever the adapter printed, so they are not checks
        if (cell.emulate?.forcedColors === "active") {
          const forced = Object.keys(props).filter((k) => FORCED_COLOURS.test(k));
          for (const k of forced) { delete props[k]; delete kinds[k]; delete via[k]; }
          if (forced.length > 0) c.report.counts["note:a colour property read under forced colors: the engine forces it on both sides, so it is not a check"] = (c.report.counts["note:a colour property read under forced colors: the engine forces it on both sides, so it is not a check"] ?? 0) + forced.length;
        }
        if (Object.keys(props).length === 0) { skip("a context with no spellable winner"); continue; }
        const g = groupOf(c, cell.emulate);
        if (cell.utility !== undefined) c.whys.set(id, whys);
        g.markup.push(html);
        g.probes.push({ id, label, part: qualified, ...(scope && { scope: scope.name }), context, props, kinds, ...(Object.keys(via).length > 0 && { via }), ...(interact.length > 0 && { interact }), ...(sized.length > 0 && { sized }) });
      }
    }
  }
  // what this form does not probe: listed once per run, with the reason
  const note = (why: string): void => { c.report.counts[`skipped:${why}`] ??= 0; };
  if (seen.dir) note("a rule in a writing direction (dir): not emulated");
  for (const e of seen.otherEnv) note(`env ${e}: not emulated`);
  note("a property the model does not set but the adapter prints (undeclared): only the properties the model's winners hold are read");
  if ((model.context.nests ?? []).length > 0) note("a has that a nested instance of the component also matches (nests: true): the markup holds one level of the component");
}

/** The global elements: a plain `globals.reset.<tags>` or `globals.elements.<tag>` rule on a type selector, later rules winning (the reset layer first). Read on an element of that tag in the default page. */
function globalsOf(c: Ctx, b: Built): void {
  const { model, core } = b;
  const byTag = new Map<string, Map<string, { kind: string; value?: unknown; path?: string }>>();
  const rules = model.rules.filter((r) => r.owner.kind === "global" && Object.keys(r.condition).length === 0);
  const rank = (p: string): number => (p.startsWith("globals.reset.") ? 0 : 1);
  for (const r of [...rules].sort((x, y) => rank(x.owner.path) - rank(y.owner.path))) {
    const sel = r.owner.path.replace(/^globals\.(reset|elements)\./, "");
    for (const tag of sel.split(",").map((t) => t.trim())) {
      if (!/^[a-z][a-z0-9]*$/.test(tag)) continue;
      const m = byTag.get(tag) ?? new Map();
      for (const d of r.declarations) m.set(d.property, d.value as never);
      byTag.set(tag, m);
    }
  }
  const conditioned = model.rules.some((r) => r.owner.kind === "global" && Object.keys(r.condition).length > 0);
  if (conditioned) c.report.counts["skipped:a global element rule under a condition (at, mode, state, env): only the plain rules are read"] ??= 0;
  if (model.rules.some((r) => r.owner.kind === "structural" && (r.condition.at !== undefined || r.condition.container !== undefined))) c.report.counts["skipped:a structural rule under at or container: not read (only parts and plain globals are)"] ??= 0;
  const g = groupOf(c, undefined);
  for (const [tag, decls] of byTag) {
    const props: Record<string, string> = {}, kinds: Record<string, string> = {};
    for (const [p, e] of decls) {
      const v = e.kind === "literal" ? e.value : e.kind === "ref" ? valueAt(model, e.path!, {}, { width: DEFAULT_WIDTH }) : undefined;
      const lit = v === undefined ? undefined : spellOf(core, v, p, model.context.rootSize);
      if (lit === undefined) { c.skip(`a global value with no CSS spelling (${tag} ${p})`); continue; }
      props[p] = lit;
      kinds[p] = (v as { kind: string }).kind;
    }
    if (Object.keys(props).length === 0) continue;
    const id = `${c.fixture.name}:globals.${tag}#${c.ids.n++}`;
    const label = `globals.${tag} {}`;
    g.probes.push({ id, label, part: `globals.${tag}`, context: {}, props, kinds });
    g.markup.push(tag === "body" ? "" : VOID.has(tag) ? `<${tag} data-lc="${id}">` : `<${tag} data-lc="${id}"></${tag}>`);
  }
}

const canon = (x: unknown): unknown => (Array.isArray(x) ? x.map(canon) : x !== null && typeof x === "object" ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, canon(v)])) : x);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

/** Runs the layers form. Each fixture is built once with the adapter and rendered as a page per emulation (the island scopes read against the child as its own root). */
export async function layersConformance({ adapter, instance = {}, fixtures, run, pageSize = 1000 }: LayersOptions): Promise<LayersReport> {
  const report: LayersReport = { failures: [], known: [], counts: { pages: 0, probes: 0, checks: 0 }, skipped: [] };
  for (const message of await capabilityFaults(adapter)) report.failures.push({ fixture: "-", part: "-", context: {}, probe: "capabilities", message });
  if (adapter.capabilities.cascade !== "layers") {
    report.failures.push({ fixture: "-", part: "-", context: {}, probe: "-", message: `adapter ${adapter.name} states cascade ${JSON.stringify(adapter.capabilities.cascade)}: this form renders CSS in a browser and needs "layers"` });
    return report;
  }
  const reports = watchReports(adapter); // the codes it reports, against the ones it declares: said once, after the fixtures
  const skip: Counts = (why, n = 1) => { report.counts[`skipped:${why}`] = (report.counts[`skipped:${why}`] ?? 0) + n; };
  for (const fx of fixtures ?? (await layersFixtures())) {
    if (aboveLevel(adapter, [fx.theme, fx.islands])) { report.skipped.push(`${fx.name}: ${ABOVE_LEVEL}`); continue; }
    const prefix = fx.prefix ?? "df";
    const themes = fx.islands === undefined ? undefined : [{ name: "root", theme: fx.theme }, ...fx.islands.map((i) => ({ name: i.name, theme: i.theme, route: "island" }))];
    const main = await buildOne(reports.adapter, instance, fx.theme, prefix, themes);
    if (main.errors.length > 0 || main.model === undefined) {
      report.failures.push({ fixture: fx.name, part: "-", context: {}, probe: "-", message: `the build failed: ${main.errors.join("; ") || "the adapter printed nothing"}` });
      continue;
    }
    const c: Ctx = { fixture: fx, report, ids: { n: 0 }, groups: new Map(), skip, whys: new Map() };
    const utilities = adapter.capabilities.utilities !== false && !(instance["skip"] as readonly string[] | undefined)?.includes("utilities");
    // said once per run, not per part: a report with no utility probe says why
    if (!utilities && main.model.rules.some((r) => r.owner.kind === "utility")) report.counts[`skipped:utility classes are not read: ${adapter.capabilities.utilities === false ? "the adapter states capabilities.utilities: false" : "the instance skips utilities"}`] ??= 0;
    const rootClasses = new Set(main.model.rules.flatMap((r) => (r.owner.kind === "utility" ? [r.owner.name!] : [])));
    probesOf(c, main, undefined, main, utilities);
    globalsOf(c, main);
    for (const isl of fx.islands ?? []) {
      const attrs = main.manifest.scopes?.[isl.name]?.attributes;
      if (attrs === undefined) { report.failures.push({ fixture: fx.name, part: "-", scope: isl.name, context: {}, probe: `island ${isl.name}`, message: "the manifest lists no such scope" }); continue; }
      const own = await buildOne(reports.adapter, instance, isl.theme, prefix);
      if (own.errors.length > 0 || own.model === undefined) { report.failures.push({ fixture: fx.name, part: "-", scope: isl.name, context: {}, probe: `island ${isl.name}`, message: `the child alone did not build: ${own.errors.join("; ")}` }); continue; }
      probesOf(c, main, { name: isl.name, attrs: Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(" ") }, own, utilities, rootClasses);
      // an island's file prints no class of its own: one only its theme has is in no sheet of this page
      if (utilities && own.model.rules.some((r) => r.owner.kind === "utility" && !rootClasses.has(r.owner.name!))) report.counts["skipped:a utility class only an island's theme has: not read (the island's file prints no utility classes)"] ??= 0;
    }
    const before = report.failures.length;
    for (const whole of c.groups.values()) {
      // a page holds at most `pageSize` probes: reading one costs a style recalculation of the page, so one page of tens of thousands of probes is quadratic
      for (let from = 0; from < whole.probes.length; from += pageSize) {
        const g = { emulate: whole.emulate, probes: whole.probes.slice(from, from + pageSize), markup: whole.markup.slice(from, from + pageSize) };
        const bodyAt = g.probes.findIndex((p, i) => g.markup[i] === "" && p.part === "globals.body");
        const bodyAttr = bodyAt < 0 ? "" : ` data-lc="${g.probes[bodyAt]!.id}"`;
        const html = `<!doctype html><html><head><meta charset="utf-8"><style>${main.css}</style></head><body${bodyAttr}>${g.markup.join("")}</body></html>`;
        report.counts["pages"]!++;
        report.counts["probes"]! += g.probes.length;
        const seen = await run({ html, probes: g.probes, emulate: g.emulate });
        const got = new Map(seen.map((o) => [`${o.id}\u0000${o.prop}`, o]));
        for (const o of seen) if (o.cancelled) report.counts["note:infinite animations cancelled before the read (their properties read at the cascade value)"] = (report.counts["note:infinite animations cancelled before the read (their properties read at the cascade value)"] ?? 0) + o.cancelled;
        for (const p of g.probes) {
          const fail = (prop: string | undefined, gotText: string | undefined, message: string): void => { report.failures.push({ fixture: fx.name, ...(p.scope && { scope: p.scope }), part: p.part, context: p.context, probe: p.label, ...(prop && { prop }), ...(gotText !== undefined && { got: gotText }), message }); };
          for (const prop of Object.keys(p.props)) {
            const o = got.get(`${p.id}\u0000${prop}`);
            if (o === undefined) { fail(prop, undefined, "the runner returned no reading"); continue; }
            if (o.skip !== undefined) { skip(o.skip); continue; }
            if (o.forced === false) { fail(prop, undefined, `a state could not be reached in this engine (${o.unreached ?? "unknown"}), so the probe is not read`); continue; }
            if (!o.taken) { skip(`a literal the engine does not know as a property (${prop})`); continue; }
            report.counts["checks"]!++;
            const colour = p.kinds[prop] === "color";
            let why: string | undefined;
            if (colour) {
              try { why = colourDiffers(new Color(o.want), o.got); } catch { why = o.got === o.want ? undefined : `cannot read the colours ${o.got} and ${o.want}`; }
            } else if (o.got !== o.want) {
              // a size that grows with the width is worked out from numbers an adapter prints rounded, and Firefox computes in steps of 1/60px: equal to 0.02px
              const near = p.props[prop]!.startsWith("clamp(") && /^-?[\d.]+px$/.test(o.got) && Math.abs(parseFloat(o.got) - parseFloat(o.want)) < 0.02;
              if (!near) why = `differs`;
            }
            const rule = c.whys.get(p.id)?.[prop];
            const expected = rule === undefined ? `the model says ${p.props[prop]}` : `expected ${p.props[prop]}`;
            if (why !== undefined) fail(prop, o.got, `the engine computes ${o.got}, ${expected} (computes ${o.want})${colour ? ` (${why})` : ""}${rule === undefined ? "" : `: ${rule}`}`);
          }
        }
      }
    }
    // the fixture's known divergences: a failure equal to one moves to `known`; a declaration nothing equals is stale
    const mine = report.failures.splice(before);
    const hit = new Set<number>();
    for (const f of mine) {
      const i = (fx.known ?? []).findIndex((k) => k.scope === f.scope && k.part === f.part && same(k.context, f.context) && k.property === f.prop && k.got === f.got);
      if (i < 0) report.failures.push(f);
      else { hit.add(i); report.known.push({ line: `${fx.name} ${f.probe} ${f.prop}`, why: fx.known![i]!.why }); }
    }
    (fx.known ?? []).forEach((k, i) => { if (!hit.has(i)) report.failures.push({ fixture: fx.name, ...(k.scope && { scope: k.scope }), part: k.part, context: { ...k.context }, probe: "-", prop: k.property, message: `a known divergence no longer happens (or the engine now computes something else than ${k.got}), remove or correct it: ${k.why}` }); });
  }
  for (const message of reports.faults()) report.failures.push({ fixture: "-", part: "-", context: {}, probe: "codes", message });
  for (const [k, n] of Object.entries(report.counts)) if (k.startsWith("skipped:")) report.skipped.push(n > 0 ? `${n} x ${k.slice(8)}` : k.slice(8));
  return report;
}
