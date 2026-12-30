// Steps 124 and 124b (M1.T4.S15): the token-tier conformance suite. `runTokenConformance({ adapter, read })` builds each fixture with the adapter under test beside a probe that reads the model through core,
// then checks what the adapter printed against `core.values()` / `core.entryAt()`. It returns a list of failures (vitest-agnostic: `./vitest` wraps it). It imports core through the package exports only.
//
// What `read` is: the adapter's own reader (README). Given the files of one instance it answers, per token and per mode combination, the value the files hold in a small neutral shape (`ReadValue`), and the name
// the adapter printed for the token. Two readers ship in `./readers` (the JSON/DTCG form and the CSS-variables form).
import { defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import type { ConditionDescriptor, Core, EntryValue, ThemeModel, ValueEntry } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { capabilityFaults, watchReports } from "./codes.js";
import { clashTheme, fixtures as defaultFixtures } from "./fixtures.js";
import type { Fixture } from "./fixtures.js";
import { conditionText, differs, envOf } from "./compare.js";
import type { AdapterUnderTest, Combo, Read, ReadValue } from "./compare.js";

export type { Fixture } from "./fixtures.js";
export type { ConditionDescriptor, EntryValue } from "@refractkit/core/adapter";
export type { AdapterUnderTest, Combo, Read, ReadEnv, ReadValue, TokenReader } from "./compare.js";
export { fixtures } from "./fixtures.js";

export interface Failure {
  check: "files" | "capabilities" | "present" | "default" | "modes" | "when" | "names" | "alias" | "isolation" | "determinism" | "unknowable" | "build" | "clash" | "islands" | "codes";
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
  const counts: Record<string, number> = { present: 0, default: 0, modes: 0, when: 0, widths: 0, names: 0, alias: 0, unknowable: 0, isolation: 0, determinism: 0, files: 0, capabilities: 0, presenceOnly: 0, clash: 0, islands: 0, codes: 0 };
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
  // and the codes it reports, against the ones it declares
  const reports = watchReports(adapter);
  const watched = defineAdapter({ ...adapter, print: async (model, core, ctx) => { const files = await reports.adapter.print(model, core, ctx); for (const f of files ?? []) if (f !== null && typeof f === "object" && "role" in f && f.role !== undefined) roles.add(String(f.role)); return files; } });
  const use = { use: watched, ...instance, ...(dropped.length > 0 && { skip: [...new Set([...userSkip, ...dropped])] }) };
  for (const k of dropped) skipped.push(`kind ${k}: not in capabilities.kinds, its tokens are built with skip and not checked`);

  counts["capabilities"]!++;
  if (!Array.isArray(caps.kinds) || caps.kinds.length === 0) fail({ check: "capabilities", fixture: "-", message: "capabilities.kinds is empty or not a list" });
  if (!["tokens", "layers", "resolve"].includes(caps.cascade)) fail({ check: "capabilities", fixture: "-", message: `capabilities.cascade is ${JSON.stringify(caps.cascade)}` });
  for (const message of await capabilityFaults(adapter)) fail({ check: "capabilities", fixture: "-", message });
  const tokenCascade = caps.cascade === "tokens";

  const unknownAt = new Set<string>();
  const unknownRange = new Set<string>();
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

    const env = envOf(core, model, Object.fromEntries(entries.map((e) => [e.path, e.kind])), prefix, hold.rootSize ?? 16);
    const modes = env.modes;
    const reader = read(out, env);
    // one reader per width a token's `when` names, asked like the page at that width (`env.when`)
    const atWidth = new Map<string, ReturnType<Read>>();
    const readerAt = (c: ConditionDescriptor): ReturnType<Read> => { const k = JSON.stringify(c); let r = atWidth.get(k); if (r === undefined) atWidth.set(k, (r = read(out, { ...env, when: c }))); return r; };
    // the ranges between the fixture's breakpoints (the other widths a token is asked at: no override may print where the model has none)
    const edges = [...new Set(model.context.breakpoints.map((b) => b.px))].sort((a, b) => a - b);
    const ranges: ConditionDescriptor[] = edges.length === 0 ? [] : [null, ...edges].map((lo, i) => { const hi = edges[i]; return { kind: "at", ...(lo !== null && { min: lo }), ...(hi !== undefined && { max: hi }), unit: "px" } as ConditionDescriptor; });
    const bpNames: Record<number, string> = Object.fromEntries(model.context.breakpoints.map((b) => [b.px, b.name]));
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
      // responsive values: each `when` entry under its own modes (the others at their defaults), read at its width; the value is the model's (`core.values()`), never the adapter's
      // the same answer as with no width: most likely a reader that does not read `env.when`
      const unread = (c: ConditionDescriptor, got: ReadValue, combo: Combo): string =>
        !readerAt(c).problems?.().length && sameRead(got, reader.value(e.path, combo)) ? " (your files give the value with no width here: the adapter did not print this entry, or the reader does not read env.when)" : "";
      for (const w of e.when) {
        const combo = w.combo ?? {};
        const where = `${conditionText(w.condition, w.condition.kind === "at" ? bpNames : {})}${Object.keys(combo).length === 0 ? " at the defaults" : ` at ${JSON.stringify(combo)}`}`;
        if (w.value === undefined) { skipped.push(`${fx.name} ${e.path}: a value that can't be known ${where}, not checked there`); continue; }
        const got = readerAt(w.condition).value(e.path, combo);
        counts["when"]!++;
        if (got === undefined) { fail({ check: "when", fixture: fx.name, path: e.path, message: `no value ${where}` }); continue; }
        const d = differs(core, w.value, e.kind, got);
        if (!d.comparable) { counts["presenceOnly"]!++; continue; }
        counts[`kind:${e.kind}`] = (counts[`kind:${e.kind}`] ?? 0) + 1;
        if (d.why === undefined) continue;
        fail({ check: "when", fixture: fx.name, path: e.path, message: `${where}: ${d.why}${unread(w.condition, got, combo)}` });
      }
      // the same ranges under every combination of the token's modes: a mode's value and a width entry can both hold, and the model says which wins (`core.valueAt`). A reader that looks a range up by its bounds
      // sees only this range's entries, so what those say (or the mode's value, when none holds) is taken too
      const spans = [...new Map(e.when.flatMap((w) => (w.condition.kind === "at" ? [[`${w.condition.min}|${w.condition.max}`, w.condition] as const] : []))).values()];
      for (const span of spans)
        for (const m of e.modes) {
          const want = core.valueAt(model, e.path, m.combo, { width: span.min ?? 0 });
          if (want === undefined) continue; // listed as skipped above
          const got = readerAt(span).value(e.path, m.combo);
          counts["widths"]!++;
          const where = `${conditionText(span, bpNames)} at ${JSON.stringify(m.combo)}`;
          if (got === undefined) { fail({ check: "when", fixture: fx.name, path: e.path, message: `no value ${where}` }); continue; }
          const size = (c: Combo = {}): number => (Object.entries(c).every(([k, v]) => m.combo[k] === v) ? Object.keys(c).length : -1);
          const same = e.when.filter((w) => w.condition.min === span.min && w.condition.max === span.max && size(w.combo) >= 0).reduce<typeof e.when[number] | undefined>((x, w) => (x !== undefined && size(x.combo) > size(w.combo) ? x : w), undefined);
          const against = [want, ...(same === undefined ? [m.value] : [same.value]).flatMap((v) => (v === undefined ? [] : [v]))].map((v) => differs(core, v, e.kind, got));
          if (against.some((d) => !d.comparable || d.why === undefined)) continue;
          fail({ check: "when", fixture: fx.name, path: e.path, message: `${where}: ${against[0]!.why} (of the \`when\` entries that hold, the one with the most modes wins, then the last; any of them beats the entry in \`modes\`)${unread(span, got, m.combo)}` });
        }
      // the other ranges, at the defaults: the value is the model's at that width (`core.valueAt` with `width`: its entries' winner order, what it reads read there) or the base (a flat reader that reads only the
      // widths it was given); an override the model does not have (a ghost) is neither
      for (const range of ranges) {
        if (e.when.some((w) => w.condition.min === range.min && w.condition.max === range.max)) continue; // asked above
        const want = core.valueAt(model, e.path, {}, { width: range.min ?? 0 });
        if (want === undefined) { if (!unknownRange.has(`${fx.name} ${e.path}`)) { unknownRange.add(`${fx.name} ${e.path}`); skipped.push(`${fx.name} ${e.path}: a value that can't be known at other widths, not checked there`); } continue; }
        const got = readerAt(range).value(e.path, {});
        counts["widths"]!++;
        if (got === undefined) { fail({ check: "when", fixture: fx.name, path: e.path, message: `no value ${conditionText(range, bpNames)} at the defaults` }); continue; }
        const against = [want, ...(e.value === undefined ? [] : [e.value])].map((v) => differs(core, v, e.kind, got));
        if (against.some((d) => !d.comparable || d.why === undefined)) continue;
        fail({ check: "when", fixture: fx.name, path: e.path, message: `${conditionText(range, bpNames)} at the defaults: ${against[0]!.why}, and the model has no other override for this range (its value at this width, or the base)` });
      }
    }
    for (const q of new Set([reader, ...atWidth.values()].flatMap((r) => r.problems?.() ?? []))) fail({ check: "when", fixture: fx.name, message: `query form not read: ${q} (the reader has no form for it; the declaration is left out)` });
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

  counts["codes"] = reports.codes().length;
  for (const message of reports.faults()) fail({ check: "codes", fixture: "-", message });

  counts["files"]!++;
  for (const role of roles) if (!KNOWN_ROLES.includes(role)) fail({ check: "files", fixture: "-", message: `a printed file has the role ${JSON.stringify(role)}: core reads ${KNOWN_ROLES.map((r) => JSON.stringify(r)).join(", ")} only (File.role)` });
  return { failures, counts, skipped };
}

const sameRead = (a: ReadValue | undefined, b: ReadValue | undefined): boolean => a !== undefined && b !== undefined && JSON.stringify(a) === JSON.stringify(b);

/** One token as a fixture checks it: the model's value at the defaults, per mode combination and per width (`core.values()`), the values the suite compares your files with. */
export interface ExpectedToken {
  path: string;
  kind: string;
  /** At the defaults of every mode; absent for a value no adapter can know (an external value, a variable: your files print the name with no value). */
  value?: EntryValue;
  /** One per combination of the modes the value changes in (`combo` names only those modes, the others at their defaults). */
  modes: readonly { combo: Combo; value?: EntryValue }[];
  /** Each responsive value: a width (`condition`, px, `max` exclusive), under the modes it names, read through `env.when`. */
  when: readonly { condition: ConditionDescriptor; combo?: Combo; value?: EntryValue }[];
  /** The path a plain reference token points at. */
  alias?: string;
}
export interface Expected {
  fixture: string;
  tokens: ExpectedToken[];
  /** A fixture with islands: each island's tokens, the page inside it (`islands: true`), by the island's name. */
  islands?: Readonly<Record<string, ExpectedToken[]>>;
}
/**
 * What the token form checks a fixture against, as data: build the fixture with no adapter but the suite's probe and take the model's values. For an author who wants to see what is asked before writing `read`
 * (`expected((await fixtures())[1])`). Throws when the fixture does not build.
 */
export async function expected(fixture: Fixture): Promise<Expected> {
  const hold: Held = { islands: [] };
  const r = await run(fixture.theme, [{ use: probe(hold) }], fixture.themes);
  if (hold.core === undefined || hold.model === undefined || hold.entries === undefined)
    throw new Error(`expected: the fixture ${fixture.name} does not build: ${r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`).join("; ")}`);
  const core = hold.core;
  const tokensOf = (model: ThemeModel, entries: readonly ValueEntry[]): ExpectedToken[] =>
    entries.map((e) => ({
      path: e.path,
      kind: e.kind,
      ...(e.value !== undefined && { value: e.value }),
      modes: e.modes.map((m) => { const v = core.entryAt(model, e.path, m.combo)?.value ?? m.value; return { combo: m.combo, ...(v !== undefined && { value: v }) }; }),
      when: e.when.map((w) => ({ condition: w.condition, ...(w.combo !== undefined && { combo: w.combo }), ...(w.value !== undefined && { value: w.value }) })),
      ...(e.alias !== undefined && { alias: e.alias }),
    }));
  return {
    fixture: fixture.name,
    tokens: tokensOf(hold.model, hold.entries),
    ...(hold.islands.length > 0 && { islands: Object.fromEntries(hold.islands.map((i) => [i.name, tokensOf(i.model, i.entries)])) }),
  };
}

/** Formats a report's failures as lines, for a test's failure message. */
export const lines = (r: Report): string[] => r.failures.map((f) => `[${f.check}] ${f.fixture}${f.path ? ` ${f.path}` : ""} (${f.who}): ${f.message}`);

export { DEFAULT_WIDTH, layerLines, layersConformance } from "./layers.js";
export type { Emulate, Interaction, KnownDivergence, LayersFailure, LayersFixture, LayersObservation, LayersOptions, LayersPage, LayersProbe, LayersReading, LayersReport, LayersRunner } from "./layers.js";
export { resolveConformance, resolveLines } from "./resolve.js";
export type { ResolveFailure, ResolveFixture, ResolveOptions, ResolveRead, ResolveReport, StyleReader } from "./resolve.js";
export { factsTheme, resolveFixtures } from "./resolve-fixtures.js";
export { nativeValue } from "./native-value.js";
export type { NativeShadow } from "./native-value.js";
export type { PartContext } from "@refractkit/core/query";
export { readProbeInPage, holdsInPage, contentWidthInPage } from "./in-page.js";
export { layersFixtures } from "./layers-fixtures.js";
