// Steps 124 and 124b (M1.T4.S15): the token-tier conformance suite. `runTokenConformance({ adapter, read })` builds each fixture with the adapter under test beside a probe that reads the model through core,
// then checks what the adapter printed against `core.values()` / `core.entryAt()`. It returns a list of failures (vitest-agnostic: `./vitest` wraps it). It imports core through the package exports only.
//
// What `read` is: the adapter's own reader (README). Given the files of one instance it answers, per token and per mode combination, the value the files hold in a small neutral shape (`ReadValue`), and the name
// the adapter printed for the token. Two readers ship in `./readers` (the JSON/DTCG form and the CSS-variables form).
import Color from "colorjs.io";
import { defineAdapter, FIRST_PARTY_KINDS } from "@theme-registry/refract/adapter";
import type { Core, EntryValue, ThemeModel, ValueEntry } from "@theme-registry/refract/adapter";
import { build } from "@theme-registry/refract/build";
import { clashTheme, fixtures as defaultFixtures } from "./fixtures.ts";
import type { Fixture } from "./fixtures.ts";

export type { Fixture } from "./fixtures.ts";
export { fixtures } from "./fixtures.ts";

/** A mode combination: only the modes named; every other mode is at its default. `{}` is the defaults. */
export type Combo = Readonly<Record<string, string | boolean>>;
/**
 * A value as read back from the adapter's files, in a neutral shape. Units: a length is in the unit of its slot as core holds it (`rem` stays `rem`), a time is in ms, a shadow's fields are px.
 * `opaque` says "a value is there, I can't read its shape": the token is checked for presence only (and counted in `presenceOnly`).
 */
export type ReadValue =
  | { type: "color"; text: string; /** the text is rounded (a few decimals): compared like hex, 1 per 8-bit channel */ lossy?: boolean }
  | { type: "length"; value: number; unit: string }
  | { type: "time"; value: number }
  | { type: "number"; value: number }
  | { type: "text"; text: string }
  | { type: "easing"; bezier: readonly [number, number, number, number] }
  | { type: "easing"; text: string }
  | { type: "fontFamily"; names: readonly string[] }
  | { type: "shadow"; layers: readonly { inset: boolean; offsetX: number; offsetY: number; blur: number; spread: number; color: string; lossy?: boolean }[] }
  | { type: "opaque" };
/** What a reader knows about the run. */
export interface ReadEnv {
  /** The build's prefix and root font size, as the model has them. */
  prefix: string;
  rootSize: number;
  /** The CSS variable the build names a token by (`core.variableName` with the build's namespaces and prefix, Q1013): a CSS reader finds a token's declaration by it. */
  variableName: (path: string) => string;
  /** Every token's path and kind. */
  kinds: Readonly<Record<string, string>>;
  /** The mode registry: each mode's values and its default (booleans for an on/off mode). A reader may read the defaults from its own files instead. */
  modes: Readonly<Record<string, { values: readonly (string | boolean)[]; default: string | boolean }>>;
  /**
   * The islands the page sits inside when the reader is asked about a page inside an island (`islands: true`), outermost first (a nested island lists the one it extends, then itself): the files hold `scopes/<name>.*` beside the
   * theme's, read after them, each island's scope element nested in the last, and the modes of the combination are set on an element inside the innermost (the case the copies of the mode blocks exist for). A reader that ignores it answers for the theme.
   */
  scope?: readonly string[];
  /** A value of the brand mode set on an element above the scope chain (a page brand outside the island, Q457): the island must not take its values. */
  brandAncestor?: string;
}
export interface TokenReader {
  /** The token paths the files hold (a path with no token in the model fails: a ghost). */
  names(): Iterable<string>;
  /** The name the adapter printed for the token, as printed (its spelling); undefined when the token is not in the files. */
  name(path: string): string | undefined;
  /** The token's value under the combination; undefined when the files print no value for it. Return undefined rather than throw. */
  value(path: string, combo: Combo): ReadValue | undefined;
  /** The path an alias token points at, when the files say so; checked against the model's alias when given. */
  alias?(path: string): string | undefined;
}
export type Read = (files: Readonly<Record<string, string | Uint8Array>>, env: ReadEnv) => TokenReader;
/** The adapter under test: the object `defineAdapter` returned. */
export type AdapterUnderTest = ReturnType<typeof defineAdapter>;

export interface Failure {
  check: "files" | "capabilities" | "present" | "default" | "modes" | "names" | "alias" | "isolation" | "determinism" | "unknowable" | "build" | "clash" | "islands";
  fixture: string;
  path?: string;
  /** Who is at fault: the adapter, or core (a behaviour of the build the suite also pins). */
  who: "adapter" | "core";
  message: string;
}
export interface Report {
  failures: Failure[];
  /** How many of each check ran, and `kind:<kind>` for each kind compared. `presenceOnly` counts tokens only checked for presence. */
  counts: Record<string, number>;
  /** Checks or parts that did not apply, with the reason. */
  skipped: string[];
}

// ---- comparing

const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
const parseColour = (text: string): Color | undefined => { try { return new Color(text); } catch { return undefined; } };
const channels = (c: Color): number[] => c.to("srgb").toGamut({ space: "srgb", method: "clip" }).coords.map((x) => Math.round((x ?? 0) * 255));
/**
 * The colour rule (ADR 0008 decision 3): hex output is within 1 per 8-bit channel (and, with 8 digits, 1/255 of alpha); any other form is within 0.05 dE on the colour module's x100 OKLab scale, alpha within 1e-4.
 */
export function colourDiffers(want: Color, gotText: string, lossy = false): string | undefined {
  const got = parseColour(gotText);
  if (!got) return `cannot read the colour ${JSON.stringify(gotText)}`;
  const dA = Math.abs((want.alpha ?? 1) - (got.alpha ?? 1));
  if (lossy || HEX.test(gotText.trim())) {
    const a = channels(want), b = channels(got);
    const ok = a.every((c, i) => Math.abs(c - b[i]!) <= 1) && dA <= 1 / 255 + 1e-9;
    return ok ? undefined : `hex differs by more than 1 per channel: ${a.join(",")} vs ${b.join(",")}, alpha ${want.alpha} vs ${got.alpha}`;
  }
  const dE = want.deltaE(got, "OK") * 100;
  return dE <= 0.05 && dA <= 1e-4 ? undefined : `dE ${dE.toFixed(3)} (limit 0.05), alpha ${want.alpha} vs ${got.alpha}`;
}
const wantColour = (core: Core, v: EntryValue): Color | undefined => {
  if (v.kind !== "color") return undefined;
  const c = (v as { value: { l: number; c: number; h: number; alpha: number } }).value;
  try { return new Color("oklch", [c.l, c.c, c.h], c.alpha); } catch { return parseColour(core.spell(v as never, "hex")); }
};
const num = (x: unknown): number | undefined => (typeof x === "number" ? x : typeof x === "object" && x !== null && typeof (x as { value?: unknown }).value === "number" ? (x as { value: number }).value : undefined);
/** Numbers compare to 1e-4, absolute, after the unit (README). */
const NUM = 1e-4;
const close = (a: number, b: number): boolean => Math.abs(a - b) <= NUM;

const KEYWORDS: Record<string, readonly [number, number, number, number]> = { ease: [0.25, 0.1, 0.25, 1], "ease-in": [0.42, 0, 1, 1], "ease-out": [0, 0, 0.58, 1], "ease-in-out": [0.42, 0, 0.58, 1] };
/** An easing in its comparable form: four numbers when it is a cubic-bezier or one of its keywords, else its text. */
const easing = (v: string | readonly number[]): readonly number[] | string => {
  if (typeof v !== "string") return v;
  const t = v.trim().toLowerCase();
  if (KEYWORDS[t]) return KEYWORDS[t]!;
  const m = t.match(/^cubic-bezier\(([^)]*)\)$/);
  if (m) { const n = m[1]!.split(",").map((x) => Number(x.trim())); if (n.length === 4 && n.every((x) => Number.isFinite(x))) return n; }
  return t.replace(/\s+/g, " ");
};
/** A font family list: the names, split at top-level commas, quotes stripped. */
const family = (s: string): string[] => s.split(",").map((x) => x.trim().replace(/^['"]|['"]$/g, "")).filter((x) => x !== "");

/** Where a value differs from the one core holds; undefined `why` when they agree. `comparable` is false for a kind this suite only checks for presence. */
export function differs(core: Core, want: EntryValue, kind: string, got: ReadValue): { comparable: boolean; why?: string } {
  const ne = (why: string) => ({ comparable: true, why });
  const ok = { comparable: true };
  if (got.type === "opaque") return { comparable: false };
  if (kind === "easing" && want.kind === "easing") {
    const w = easing((want as { value: string }).value);
    const g = got.type === "easing" ? ("bezier" in got ? easing(got.bezier) : easing(got.text)) : got.type === "text" ? easing(got.text) : undefined;
    if (g === undefined) return ne(`wanted an easing, the files hold ${got.type}`);
    const same = typeof w === "string" || typeof g === "string" ? w === g : w.length === g.length && w.every((x, i) => close(x, g[i]!));
    return same ? ok : ne(`easing ${JSON.stringify(w)} vs ${JSON.stringify(g)}`);
  }
  if (kind === "fontFamily") {
    const w = family(String((want as { value: unknown }).value));
    const g = got.type === "fontFamily" ? [...got.names] : got.type === "text" ? family(got.text) : undefined;
    if (g === undefined) return ne(`wanted a font family, the files hold ${got.type}`);
    return w.length === g.length && w.every((x, i) => x === g[i]) ? ok : ne(`family ${JSON.stringify(w)} vs ${JSON.stringify(g)}`);
  }
  switch (want.kind) {
    case "color": {
      if (got.type !== "color") return ne(`wanted a colour, the files hold ${got.type}`);
      const w = wantColour(core, want);
      if (!w) return ne("core's colour can't be read");
      const why = colourDiffers(w, got.text, got.lossy);
      return why === undefined ? ok : ne(`colour differs (${why})`);
    }
    case "length": {
      const w = want as { value: number; unit: string };
      if (got.type === "number" && w.value === 0 && got.value === 0) return ok;
      if (got.type !== "length") return ne(`wanted a length, the files hold ${got.type}`);
      return close(got.value, w.value) && got.unit === w.unit ? ok : ne(`${w.value}${w.unit} vs ${got.value}${got.unit}`);
    }
    case "time": {
      const w = (want as { value: number }).value;
      return got.type === "time" && close(got.value, w) ? ok : ne(`${w}ms vs ${JSON.stringify(got)}`);
    }
    case "number": {
      const w = (want as { value: number }).value;
      return got.type === "number" && close(got.value, w) ? ok : ne(`${w} vs ${JSON.stringify(got)}`);
    }
    case "string": {
      const flat = (s: string): string => s.replace(/\s+/g, " ").trim();
      const w = flat(String((want as { value: unknown }).value));
      return got.type === "text" && flat(got.text) === w ? ok : ne(`${JSON.stringify(w)} vs ${JSON.stringify(got)}`);
    }
    default:
      break;
  }
  if (kind === "shadow" && want.kind === "shadow") {
    if (got.type !== "shadow") return ne(`wanted a shadow, the files hold ${got.type}`);
    const layers = want.value as readonly Record<string, EntryValue>[];
    if (layers.length !== got.layers.length) return ne(`${layers.length} layers vs ${got.layers.length}`);
    for (const [i, l] of layers.entries()) {
      const g = got.layers[i]!;
      const flag = l["inset"] as unknown;
      const inset = flag === true || (typeof flag === "object" && flag !== null && (flag as { value?: unknown }).value === true);
      if (inset !== g.inset) return ne(`layer ${i} inset ${inset} vs ${g.inset}`);
      for (const f of ["offsetX", "offsetY", "blur", "spread"] as const) {
        const w = l[f] === undefined ? 0 : num(l[f]);
        if (w === undefined || !close(w, g[f])) return ne(`layer ${i} ${f} ${w} vs ${g[f]}`);
      }
      const wc = l["color"] === undefined ? undefined : wantColour(core, l["color"]);
      if (!wc) return ne(`layer ${i} colour: core's colour can't be read`);
      const why = colourDiffers(wc, g.color, g.lossy);
      if (why !== undefined) return ne(`layer ${i} colour differs (${why})`);
    }
    return ok;
  }
  return { comparable: false };
}

// ---- the run

const ALL_KINDS: string[] = [...FIRST_PARTY_KINDS];
interface Held { core?: Core; model?: ThemeModel; entries?: ValueEntry[]; prefix?: string; rootSize?: number; islands: { name: string; chain: string[]; model: ThemeModel; entries: ValueEntry[] }[] }
/** A probe that reads the model through core and prints nothing: how the suite gets `core` and the model out of a build. A token adapter, so a value that can't be known has none here. */
const probe = (hold: Held) =>
  defineAdapter({
    name: "conformance-probe",
    capabilities: { kinds: ALL_KINDS, cascade: "tokens" },
    print(model, core, ctx) {
      if (ctx.brand === undefined) Object.assign(hold, { core, model, entries: core.values(model), prefix: ctx.prefix, rootSize: ctx.rootSize });
      else if (model.scope !== undefined) hold.islands.push({ name: ctx.brand, chain: [...(model.scope.inside ?? []), ctx.brand], model, entries: core.values(model) });
      return [];
    },
  });
/** Suite-owned stubs for the isolation check (they don't depend on what core has built): one that stops with "not built yet", one that fails. */
const stub = (name: string, message: string) => defineAdapter({ name, capabilities: { kinds: ALL_KINDS, cascade: "layers" }, print() { throw new Error(message); } });
const notYet = stub("conformance-not-yet", "this adapter is not built yet");
const failing = stub("conformance-failing", "conformance: a failing instance");

type Files = Record<string, string | Uint8Array>;
/** One build with the given adapter instances. The config's `use` is typed as a name only, though the build takes an adapter object (core's `AdapterInstance` is narrower than what it runs): the one cast is here. */
const run = (theme: Record<string, unknown>, adapters: readonly { use: unknown; [k: string]: unknown }[], themes?: readonly Record<string, unknown>[]) => build(theme as never, { prefix: "df", adapters, ...(themes !== undefined && { themes }) } as never);
/** The output of one instance as comparable text (bytes as base64), path order fixed. */
const fingerprint = (out: Files | undefined): string =>
  JSON.stringify(Object.keys(out ?? {}).sort().map((k) => [k, typeof out![k] === "string" ? out![k] : `bytes:${Buffer.from(out![k] as Uint8Array).toString("base64")}`]));

export interface Options {
  adapter: AdapterUnderTest;
  read: Read;
  /** Extra keys on the adapter's config instance (its options, `skip`, ...). */
  instance?: Record<string, unknown>;
  /** Replaces the default fixtures (the worked example and the small themes). */
  fixtures?: readonly Fixture[];
  /** The name the adapter prints for a path, in its spelling; when given, the printed name must equal it (a CSS adapter passes `core.variableName`, the one speller of a token's variable). */
  expectedName?: (path: string, core: Core, env: { prefix: string }) => string;
  /** Run only these checks. Default: all. */
  only?: readonly Failure["check"][];
  /**
   * Also check the islands of the fixtures that have them: `read` is asked about the page inside each island (`env.scope`), and every token under every combination of the island's own modes must read as the island's model says. Default off:
   * an adapter that prints no island file (the toy) leaves it off.
   */
  islands?: boolean;
}

export async function runTokenConformance({ adapter, read, instance = {}, fixtures, expectedName, only, islands: checkIslands = false }: Options): Promise<Report> {
  const failures: Failure[] = [];
  const counts: Record<string, number> = { present: 0, default: 0, modes: 0, names: 0, alias: 0, unknowable: 0, isolation: 0, determinism: 0, files: 0, capabilities: 0, presenceOnly: 0, clash: 0, islands: 0 };
  const skipped: string[] = [];
  const on = (c: Failure["check"]): boolean => only === undefined || only.includes(c);
  const fail = (f: Omit<Failure, "who"> & { who?: Failure["who"] }): void => { if (on(f.check)) failures.push({ who: "adapter", ...f }); };
  const name = adapter.name;
  const list = fixtures ?? (await defaultFixtures());
  const caps = adapter.capabilities;
  const kindsOut: readonly string[] = caps.kinds;

  // an out-of-kind token makes core refuse the whole instance (ADR 0010 d10): the author's way out is `skip`, so the fixtures are built with it
  const dropped = ALL_KINDS.filter((k) => !kindsOut.includes(k));
  const userSkip = Array.isArray(instance["skip"]) ? (instance["skip"] as string[]) : [];
  // the files the adapter prints carry a `role` only from the list core reads (Q828); the suite sees them through a wrapper of print()
  const roles = new Set<string>();
  const KNOWN_ROLES = ["derivations"];
  const watched = defineAdapter({ ...adapter, print: async (model, core, ctx) => { const files = await adapter.print(model, core, ctx); for (const f of files ?? []) if (f !== null && typeof f === "object" && "role" in f && f.role !== undefined) roles.add(String(f.role)); return files; } });
  const use = { use: watched, ...instance, ...(dropped.length > 0 && { skip: [...new Set([...userSkip, ...dropped])] }) };
  for (const k of dropped) skipped.push(`kind ${k}: not in capabilities.kinds, its tokens are built with skip and not checked`);
  skipped.push("responsive values (when): not checked, the registry comes with M1.T6.S7");

  counts["capabilities"]!++;
  if (!Array.isArray(caps.kinds) || caps.kinds.length === 0) fail({ check: "capabilities", fixture: "-", message: "capabilities.kinds is empty or not a list" });
  if (!["tokens", "layers", "resolve"].includes(caps.cascade)) fail({ check: "capabilities", fixture: "-", message: `capabilities.cascade is ${JSON.stringify(caps.cascade)}` });
  const tokenCascade = caps.cascade === "tokens";

  const unknownAt = new Set<string>();
  for (const fx of list) {
    const hold: Held = { islands: [] };
    const r = await run(fx.theme, [use, { use: probe(hold) }], fx.themes);
    const errors = r.messages.filter((m) => m.level === "error");
    if (hold.core === undefined || hold.model === undefined || hold.entries === undefined) {
      fail({ check: "build", fixture: fx.name, who: "core", message: `the build failed before printing: ${errors.map((m) => `${m.code} ${m.path}`).join("; ") || "no error reported"}` });
      continue;
    }
    const { core, model, entries } = hold;
    const prefix = hold.prefix ?? "df";
    const out = r.outputs[name];
    if (out === undefined) {
      fail({ check: "build", fixture: fx.name, message: `the adapter printed nothing: ${errors.map((m) => `${m.code} ${m.path}: ${m.problem}`).join("; ") || "no error reported"}` });
      continue;
    }

    // determinism: a second build prints the same bytes
    counts["determinism"]!++;
    const again = await run(fx.theme, [use], fx.themes);
    if (fingerprint(again.outputs[name]) !== fingerprint(out)) fail({ check: "determinism", fixture: fx.name, message: "two builds of the same theme printed different files (your adapter is not deterministic)" });

    const modes: Record<string, { values: readonly (string | boolean)[]; default: string | boolean }> = {};
    for (const [m, info] of Object.entries(model.context.modes)) modes[m] = info.kind === "values" ? { values: info.values, default: info.default } : { values: [false, true], default: false };
    const reader = read(out, { prefix, rootSize: hold.rootSize ?? 16, variableName: (p) => core!.variableName(p, { prefix }), kinds: Object.fromEntries(entries.map((e) => [e.path, e.kind])), modes });
    // core's report of an unknowable value ends `(the instance <name>)` (no structured field carries the instance yet)
    const unknowable = new Set(r.messages.filter((m) => m.code === "adapter.unknowable" && m.problem.endsWith(`(the instance ${name})`)).map((m) => m.path));

    const wanted = entries.filter((e) => kindsOut.includes(e.kind));
    const paths = new Set(wanted.map((e) => e.path));
    for (const p of reader.names()) if (!paths.has(p)) fail({ check: "present", fixture: fx.name, path: p, message: "the files hold a token the model does not have (a ghost)" });

    const seenNames = new Map<string, string>();
    for (const e of wanted) {
      const shown = reader.name(e.path);
      counts["present"]!++;
      if (shown === undefined) {
        fail({ check: "present", fixture: fx.name, path: e.path, message: "the token is not in the adapter's files" });
        continue;
      }
      counts["names"]!++;
      const other = seenNames.get(shown);
      if (other !== undefined) fail({ check: "names", fixture: fx.name, path: e.path, message: `printed as ${shown}, the name of ${other} too` });
      else seenNames.set(shown, e.path);
      if (expectedName !== undefined) {
        const want = expectedName(e.path, core, { prefix });
        if (want !== shown) fail({ check: "names", fixture: fx.name, path: e.path, message: `printed as ${shown}, the expected spelling is ${want}` });
      }
      if (reader.alias !== undefined) {
        const got = reader.alias(e.path);
        counts["alias"]!++;
        if (got !== undefined && got !== e.alias) fail({ check: "alias", fixture: fx.name, path: e.path, message: `the files say it aliases ${got}, the model says ${e.alias ?? "no alias"}` });
      }

      if (e.value === undefined) {
        counts["unknowable"]!++;
        if (tokenCascade && !unknowable.has(e.path)) fail({ check: "unknowable", fixture: fx.name, path: e.path, who: "core", message: "no value and no adapter.unknowable report from core" });
        if (tokenCascade && reader.value(e.path, {}) !== undefined) fail({ check: "unknowable", fixture: fx.name, path: e.path, message: "printed with a value, but the value can't be known" });
        continue;
      }
      const check = (kind: "default" | "modes", want: EntryValue, combo: Combo): void => {
        const got = reader.value(e.path, combo);
        const where = Object.keys(combo).length === 0 ? "at the defaults" : `at ${JSON.stringify(combo)}`;
        if (got === undefined) { counts[kind]!++; return fail({ check: kind, fixture: fx.name, path: e.path, message: `no value ${where}` }); }
        const d = differs(core, want, e.kind, got);
        if (!d.comparable) { counts["presenceOnly"]!++; return; }
        counts[kind]!++;
        counts[`kind:${e.kind}`] = (counts[`kind:${e.kind}`] ?? 0) + 1;
        if (d.why !== undefined) fail({ check: kind, fixture: fx.name, path: e.path, message: `${where}: ${d.why}` });
      };
      check("default", e.value, {});
      for (const m of e.modes) {
        const at = core.entryAt(model, e.path, m.combo);
        const want = at?.value ?? m.value;
        if (want === undefined) {
          if (!unknownAt.has(`${fx.name} ${e.path}`)) { unknownAt.add(`${fx.name} ${e.path}`); skipped.push(`${fx.name} ${e.path}: a value that can't be known under ${JSON.stringify(m.combo)}, not checked there`); }
          continue;
        }
        check("modes", want, m.combo);
      }
    }
    if (tokenCascade) for (const p of unknowable) if (!entries.some((e) => e.path === p)) fail({ check: "unknowable", fixture: fx.name, path: p, who: "core", message: "reported unknowable but not a token" });

    // islands: the page inside each island (the modes set inside its scope element) reads as the island's own model says, for every token under every combination of the modes it depends on
    if (checkIslands)
      for (const isle of hold.islands) {
        // the page inside the island, then once more under every non-default value of the brand mode set on an element above it (Q457: the island holds its own values there too)
        const brandMode = modes["brand"];
        const brandValues = brandMode === undefined ? [] : brandMode.values.filter((v) => v !== brandMode.default).map(String);
        for (const brandAncestor of [undefined, ...brandValues]) {
                  const inside = read(out, { prefix, rootSize: hold.rootSize ?? 16, variableName: (p) => core!.variableName(p, { prefix }), kinds: Object.fromEntries(isle.entries.map((e) => [e.path, e.kind])), modes, scope: isle.chain, ...(brandAncestor !== undefined && { brandAncestor }) });
        for (const e of isle.entries.filter((x) => kindsOut.includes(x.kind))) {
          if (e.value === undefined) continue;
          const combos: { want: EntryValue; combo: Combo }[] = [{ want: e.value, combo: {} }, ...e.modes.flatMap((m) => { const at = core.entryAt(isle.model, e.path, m.combo)?.value ?? m.value; return at === undefined ? [] : [{ want: at, combo: m.combo }]; })];
          for (const { want, combo } of combos) {
            const got = inside.value(e.path, combo);
            const where = `inside the island ${isle.chain.join(" > ")}${brandAncestor === undefined ? "" : ` under the brand ${brandAncestor}`}${Object.keys(combo).length === 0 ? " at the defaults" : ` at ${JSON.stringify(combo)}`}`;
            counts["islands"]!++;
            if (got === undefined) { fail({ check: "islands", fixture: fx.name, path: e.path, message: `no value ${where}` }); continue; }
            const d = differs(core, want, e.kind, got);
            if (!d.comparable) { counts["presenceOnly"]!++; continue; }
            if (d.why !== undefined) fail({ check: "islands", fixture: fx.name, path: e.path, message: `${where}: ${d.why}` });
          }
        }
        }
      }

    // isolation, once, on the first fixture: a stub that stops "not built yet" and one that fails, before and after the adapter; the adapter prints the same files
    if (fx === list[0]) {
      counts["isolation"]!++;
      const sets: [string, unknown[]][] = [
        ["a not-yet stub first", [{ use: notYet }, use]],
        ["a failing stub first", [{ use: failing }, use]],
        ["a failing stub last", [use, { use: failing }]],
      ];
      for (const [label, set] of sets) {
        const iso = await run(fx.theme, set as never, fx.themes);
        const printed = iso.outputs[name];
        if (printed === undefined || Object.keys(printed).length === 0) fail({ check: "isolation", fixture: fx.name, message: `${label} stopped the adapter from printing` });
        else if (fingerprint(printed) !== fingerprint(out)) fail({ check: "isolation", fixture: fx.name, message: `${label} changed what the adapter printed` });
        if (!iso.messages.some((m) => m.code === "adapter.failed")) fail({ check: "isolation", fixture: fx.name, who: "core", message: `core did not report the stub (adapter.failed) for ${label}` });
      }
    }
  }

  // core refuses a kind outside `kinds`, and the adapter is not asked (core's behaviour, ADR 0010 d10: no skip here)
  if (!dropped.includes("gradient")) skipped.push("capabilities refusal: the adapter lists gradient, so no kind this suite can build is outside its kinds");
  else {
    counts["capabilities"]!++;
    let asked = false;
    const spy = defineAdapter({ ...adapter, print: (model, core, ctx) => { asked = true; return adapter.print(model, core, ctx); } });
    const g = await run(
      { format: 2, colors: { a: "#336699", b: "#112233" }, effects: { gradient: { fade: { angle: 180, stops: [{ color: { ref: "colors.a" } }, { color: { ref: "colors.b" }, position: 1 }] } } } },
      [{ use: spy, ...instance }, { use: probe({ islands: [] }) }],
    );
    const refused = g.messages.filter((m) => m.code === "adapter.capability").map((m) => m.path);
    if (refused.join() !== "effects.gradient.fade") fail({ check: "capabilities", fixture: "gradient", who: "core", message: `a gradient token outside kinds was not refused by core (adapter.capability at: ${refused.join(", ") || "nowhere"})` });
    if (asked || g.outputs[name] !== undefined) fail({ check: "capabilities", fixture: "gradient", who: "core", message: "the adapter was asked to print although a kind is outside capabilities.kinds" });
  }

  // a real printed-name clash: core refuses the build (C26), the instance prints nothing
  counts["clash"]!++;
  const c = await run(clashTheme.theme, [{ use: adapter, ...instance }]);
  if (!c.messages.some((m) => m.code === "name.clash" && m.level === "error")) fail({ check: "clash", fixture: clashTheme.name, who: "core", message: "two paths with one kebab form did not yield name.clash" });
  if (c.outputs[name] !== undefined) fail({ check: "clash", fixture: clashTheme.name, who: "core", message: "the instance printed although the names clash" });

  counts["files"]!++;
  for (const role of roles) if (!KNOWN_ROLES.includes(role)) fail({ check: "files", fixture: "-", message: `a printed file has the role ${JSON.stringify(role)}: core reads ${KNOWN_ROLES.map((r) => JSON.stringify(r)).join(", ")} only (File.role)` });
  return { failures, counts, skipped };
}

/** Formats a report's failures as lines, for a test's failure message. */
export const lines = (r: Report): string[] => r.failures.map((f) => `[${f.check}] ${f.fixture}${f.path ? ` ${f.path}` : ""} (${f.who}): ${f.message}`);

export { layerLines, layersConformance } from "./layers.ts";
export type { Emulate, Interaction, KnownDivergence, LayersFailure, LayersFixture, LayersObservation, LayersOptions, LayersPage, LayersProbe, LayersReading, LayersReport, LayersRunner } from "./layers.ts";
export { readProbeInPage, holdsInPage } from "./in-page.ts";
export { delta, layersFixtures, modedPartsTheme, parent, spacing, withBrands } from "./layers-fixtures.ts";
