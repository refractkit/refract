// M1.T6.S16: the "layers" form of the conformance suite (ADR 0010 decision 10): `layersConformance({ adapter, run })` builds a theme with a CSS-printing adapter, makes a page per fixture and emulation, and compares the engine's computed styles per element
// with the model's winners: every part in the contexts the model names (the defaults; an axis value; a state; an axis with a state; two states; a mode; a mode with an axis, a state or another mode; modes nested; a mode on an island's own element;
// an OS-bound mode with and without an attribute; reduced motion), each part inside its root and its `requires` ancestors, each island scope, and the global elements.
// The oracle is the model query (`resolve()` of `@theme-registry/refract/query`), never the adapter's own print: a wrong adapter cannot agree with itself.
// The browser is not here: the caller passes `run`, a function from a page to computed styles (`LayersRunner`), which only drives a browser (`./in-page.ts` holds what is evaluated in the page). `./playwright` has one for Chromium, Firefox and WebKit.
// The markup comes from the build's manifest (class names, attribute names), as an app would write it.
import { defineAdapter } from "@theme-registry/refract/adapter";
import type { Core, ThemeModel } from "@theme-registry/refract/adapter";
import { build } from "@theme-registry/refract/build";
import { resolve, uncovered, valueAt } from "@theme-registry/refract/query";
import type { PartContext } from "@theme-registry/refract/query";
import Color from "colorjs.io";
import { colourDiffers } from "./index.ts";
import type { AdapterUnderTest } from "./index.ts";
import { layersFixtures } from "./layers-fixtures.ts";

/** What a page emulates before it is read: the OS settings an OS-bound mode and `env` rules follow. */
export interface Emulate {
  colorScheme?: "light" | "dark";
  reducedMotion?: "reduce" | "no-preference";
  contrast?: "more" | "no-preference";
}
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

interface ManifestPart { className: string; element?: string; instance?: string | null; requires?: { within?: string }; styles?: { states?: string[]; properties?: Record<string, unknown> } }
interface Manifest {
  components?: Record<string, { parts: Record<string, ManifestPart>; axes?: Record<string, { attribute: string; values: string[]; default: string; parts: string[] }> }>;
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
const px = (n: number): string => `${Math.round(n * 1e4) / 1e4}px`;

/** A model value as CSS text; a structured value (a shadow) is spelled by `spellShadow`. A time is held in ms (ADR 0008 decision 3): a number on a duration or a delay is milliseconds. */
function spellOf(core: Core, v: unknown, property: string): string | undefined {
  const x = v as { kind: string; value?: unknown; unit?: string; text?: string };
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
/** A shadow: `[inset] offsetX offsetY blur spread color` per layer, joined with `, `; each field a literal or a reference read under `modes`. Undefined when a field cannot be read. */
function spellShadow(model: ThemeModel, core: Core, layers: readonly Record<string, Field>[], modes: Record<string, string | boolean>): string | undefined {
  const one = (f: Field | undefined, length: boolean): string | undefined | null => {
    if (f === undefined) return null;
    const v = f.kind === "ref" ? valueAt(model, f.path!, modes) : f.kind === "literal" ? (f.value as Field) : undefined;
    if (v === undefined) return undefined;
    if (length && v.kind === "number" && typeof v.value === "number") return px(v.value);
    return spellOf(core, v, "boxShadow");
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
  const spy = defineAdapter({ name: "layers-spy", capabilities: { kinds: adapter.capabilities.kinds, cascade: "tokens" }, print: (model, core, ctx) => { if (ctx.brand === undefined) kept = { model, core }; return []; } });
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
interface Cell {
  levels: Level[];
  axes: Record<string, string>;
  states: StateOn[];
  emulate?: Emulate;
  env?: string;
  /** An OS-bound mode with no attribute: the model takes the bound value. */
  os?: { mode: string; value: string };
}
/** `markup[i]` is the markup of `probes[i]` (empty for the body probe, whose `data-lc` goes on the body element). */
interface Group { emulate: Emulate; markup: string[]; probes: LayersProbe[] }
type Counts = (why: string, n?: number) => void;

const keyOf = (e: Emulate | undefined): string => JSON.stringify(e ?? {});

interface Ctx { fixture: LayersFixture; report: LayersReport; ids: { n: number }; groups: Map<string, Group>; skip: Counts }
const groupOf = (c: Ctx, e: Emulate | undefined): Group => {
  const k = keyOf(e);
  if (!c.groups.has(k)) c.groups.set(k, { emulate: e ?? {}, markup: [], probes: [] });
  return c.groups.get(k)!;
};

/** The probes of one built theme: markup and expected values, grouped by emulation. `scope` wraps every probe in an island's attributes; `truth` is the build the oracle reads (the island's own for an island). */
function probesOf(c: Ctx, b: Built, scope: { name: string; attrs: string } | undefined, truth: Built): void {
  const { model, core, prefix } = truth;
  const { fixture, report, skip } = c;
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
  const seen = { has: false, at: false, container: false, dir: false, otherEnv: new Set<string>() };
  for (const r of model.rules) {
    const cond = r.condition as { has?: unknown; at?: unknown; container?: unknown; env?: unknown[] };
    if (r.owner.kind === "part") {
      if (cond.has !== undefined) seen.has = true;
      if (cond.at !== undefined) seen.at = true;
      if (cond.container !== undefined) seen.container = true;
    }
    for (const e of cond.env ?? []) { if (typeof e !== "string") seen.dir = true; else if (e !== "reduced-motion") seen.otherEnv.add(e); }
  }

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
      if (part.requires !== undefined && Object.keys(part.requires).some((k) => k !== "within")) { skip("a part requiring more than within"); continue; }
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
        if (e === "reduced-motion") add({ emulate: { reducedMotion: "reduce" }, env: e }); else skip(`env ${e}: not emulated`);
      }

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
        };
        const label = `${scope ? `[${scope.name}] ` : ""}${qualified} ${JSON.stringify(context)}`;
        // the elements: the root, its ancestors, the part; a state or an axis goes on the element it names
        const interact: { id: string; kind: Interaction }[] = [];
        let unknown = false;
        const elementId = (partName: string): string => (partName === pname ? id : `${id}/${partName}`);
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
          return `<${p.element ?? "div"} class="${p.className}" ${attrs.join(" ")}${cell.states.some((s) => s.on === partName && INTERACT[s.name] === "focus") ? ' tabindex="0"' : ""} data-lc="${elementId(partName)}">`;
        });
        if (unknown) { skip(`a state with no way to force it (${cell.states.map((s) => s.name).join(", ")})`); continue; }
        const close = [...chain].reverse().map((partName) => `</${comp.parts[partName]!.element ?? "div"}>`);
        interact.sort((x, y) => ["hover", "active", "focus"].indexOf(x.kind) - ["hover", "active", "focus"].indexOf(y.kind));
        const html = wrap(open.join("") + (VOID.has(comp.parts[pname]!.element ?? "") ? "" : "x") + close.join(""), cell.levels); // one text node in the part, so it has a box a pointer can reach

        // the oracle
        const modesIn = { ...(cell.os && { [cell.os.mode]: modeValue(cell.os.mode, cell.os.value) }), ...foldModes(cell.levels) };
        const ctx: PartContext = {
          ...(Object.keys(modesIn).length > 0 && { modes: modesIn }),
          ...(Object.keys(axesOn(cell.axes, pname)).length > 0 && { axes: axesOn(cell.axes, pname) }),
          // a pressed element is a hovered one: the pointer that presses it is over it, so the engine holds `hover` with `active` and the oracle reads both
          ...(cell.states.some((s) => s.on === pname) && { states: [...new Set([...cell.states.filter((s) => s.on === pname).map((s) => s.name), ...(cell.states.some((s) => s.on === pname && s.name === "active") && vocab.has("hover") ? ["hover"] : [])])] }),
          ...(cell.env !== undefined && { env: [cell.env] }),
          ...(above.length > 0 && {
            ancestors: above.map((a) => ({
              part: `${cname}.${a}`,
              ...(Object.keys(axesOn(cell.axes, a)).length > 0 && { axes: axesOn(cell.axes, a) }),
              ...(cell.states.some((s) => s.on === a) && { states: cell.states.filter((s) => s.on === a).map((s) => s.name) }),
            })),
          }),
        };
        let resolved;
        try { resolved = resolve(model, qualified, ctx); } catch (e) { report.failures.push({ fixture: fixture.name, ...(scope && { scope: scope.name }), part: qualified, context, probe: label, message: `the model query threw: ${(e as Error).message}` }); continue; }
        const eff = { ...Object.fromEntries(modes.map((m) => [m.name, modeValue(m.name, m.default)])), ...modesIn } as Record<string, string | boolean>;
        const props: Record<string, string> = {}, kinds: Record<string, string> = {};
        for (const r of resolved) {
          let lit = spellOf(core, r.value, r.property);
          const v = r.value as { kind: string; expr?: { kind: string; valueKind?: string; layers?: Record<string, Field>[] } };
          if (lit === undefined && v.kind === "unresolved" && v.expr?.kind === "struct" && v.expr.valueKind === "shadow") lit = spellShadow(model, core, v.expr.layers ?? [], eff);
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
        if (Object.keys(props).length === 0) { skip("a context with no spellable winner"); continue; }
        const g = groupOf(c, cell.emulate);
        g.markup.push(html);
        g.probes.push({ id, label, part: qualified, ...(scope && { scope: scope.name }), context, props, kinds, ...(Object.keys(via).length > 0 && { via }), ...(interact.length > 0 && { interact }) });
      }
    }
  }
  // what this form does not probe: listed once per run, with the reason
  const note = (why: string): void => { c.report.counts[`skipped:${why}`] ??= 0; };
  if (seen.has) note("a rule reading a descendant (has): needs a descendant instance of the component (components-has-nesting.test.ts)");
  if (seen.at) note("a rule at a breakpoint (at): needs a viewport size per breakpoint, which this form does not drive");
  if (seen.container) note("a rule in a container (container): needs a container size per interval, which this form does not drive");
  if (seen.dir) note("a rule in a writing direction (dir): not emulated");
  for (const e of seen.otherEnv) note(`env ${e}: not emulated`);
  note("a property the model does not set but the adapter prints (undeclared): only the properties the model's winners hold are read");
  note("forced colors: not emulated (the printed fix is checked in refract-css)");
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
  const g = groupOf(c, undefined);
  for (const [tag, decls] of byTag) {
    const props: Record<string, string> = {}, kinds: Record<string, string> = {};
    for (const [p, e] of decls) {
      const v = e.kind === "literal" ? e.value : e.kind === "ref" ? valueAt(model, e.path!, {}) : undefined;
      const lit = v === undefined ? undefined : spellOf(core, v, p);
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
  if (adapter.capabilities.cascade !== "layers") {
    report.failures.push({ fixture: "-", part: "-", context: {}, probe: "-", message: `adapter ${adapter.name} states cascade ${JSON.stringify(adapter.capabilities.cascade)}: this form renders CSS in a browser and needs "layers"` });
    return report;
  }
  const skip: Counts = (why, n = 1) => { report.counts[`skipped:${why}`] = (report.counts[`skipped:${why}`] ?? 0) + n; };
  for (const fx of fixtures ?? (await layersFixtures())) {
    const prefix = fx.prefix ?? "df";
    const themes = fx.islands === undefined ? undefined : [{ name: "root", theme: fx.theme }, ...fx.islands.map((i) => ({ name: i.name, theme: i.theme, route: "island" }))];
    const main = await buildOne(adapter, instance, fx.theme, prefix, themes);
    if (main.errors.length > 0 || main.model === undefined) {
      report.failures.push({ fixture: fx.name, part: "-", context: {}, probe: "-", message: `the build failed: ${main.errors.join("; ") || "the adapter printed nothing"}` });
      continue;
    }
    const c: Ctx = { fixture: fx, report, ids: { n: 0 }, groups: new Map(), skip };
    probesOf(c, main, undefined, main);
    globalsOf(c, main);
    for (const isl of fx.islands ?? []) {
      const attrs = main.manifest.scopes?.[isl.name]?.attributes;
      if (attrs === undefined) { report.failures.push({ fixture: fx.name, part: "-", scope: isl.name, context: {}, probe: `island ${isl.name}`, message: "the manifest lists no such scope" }); continue; }
      const own = await buildOne(adapter, instance, isl.theme, prefix);
      if (own.errors.length > 0 || own.model === undefined) { report.failures.push({ fixture: fx.name, part: "-", scope: isl.name, context: {}, probe: `island ${isl.name}`, message: `the child alone did not build: ${own.errors.join("; ")}` }); continue; }
      probesOf(c, main, { name: isl.name, attrs: Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(" ") }, own);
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
            } else if (o.got !== o.want) why = `differs`;
            if (why !== undefined) fail(prop, o.got, `the engine computes ${o.got}, the model says ${p.props[prop]} (computes ${o.want})${colour ? ` (${why})` : ""}`);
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
  for (const [k, n] of Object.entries(report.counts)) if (k.startsWith("skipped:")) report.skipped.push(n > 0 ? `${n} x ${k.slice(8)}` : k.slice(8));
  return report;
}
