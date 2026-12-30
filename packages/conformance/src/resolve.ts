// M2.1.T3.S4: the "resolve" form of the conformance suite (ADR 0010 decisions 10 and 13), for an adapter with `cascade: "resolve"` (a target with no cascade, React Native): `resolveConformance({ adapter, read })` builds each fixture with the adapter,
// asks the author's reader for the style the files give a part in a context, and compares it with the model's winners there. No browser and no cascade.
// The oracle is the model query (`resolve()` and `contexts()` of `@refractkit/core/query`) over the model the adapter was given (what `skip` leaves out is in neither), never the adapter's own call.
// The contexts of a part are core's (`contexts()`: every look its rules tell apart, times every combination of the modes they read), the part under its ancestors' looks where it inherits from them, each under each value of every other mode, alone,
// and at the widths where a token it reads changes (./resolve-contexts.ts). Nothing is capped; `counts` holds how many were read, per fixture too.
// Everything exported here is experimental, as the part queries are, until the React Native adapter (M3.3).
import Color from "colorjs.io";
import { defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import type { Core, EntryValue, ThemeModel } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { parts, resolve, uncovered } from "@refractkit/core/query";
import type { PartContext, Resolved } from "@refractkit/core/query";
import { capabilityFaults, watchReports } from "./codes.js";
import { colourDiffers, differs, envOf } from "./compare.js";
import type { AdapterUnderTest, ReadEnv, ReadValue } from "./compare.js";
import type { Fixture } from "./fixtures.js";
import type { LayersFixture } from "./layers.js";
import { contextsOf, contextText } from "./resolve-contexts.js";
import { resolveFixtures } from "./resolve-fixtures.js";

/** What the author's reader answers about one build's files. @experimental */
export interface StyleReader {
  /** The parts the files hold, qualified (`button.root`). */
  parts(): string[];
  /**
   * The style the files give the part in the context: CSS property name (camelCase, longhands as core's `resolve()` names them) to the value, inherited text values included. Undefined when the files hold no such part. A field the context
   * leaves out is at its default (`PartContext`); a non-root part whose `ancestors` leave its root out sits in one at its defaults.
   */
  style(part: string, context: PartContext): Readonly<Record<string, ReadValue | undefined>> | undefined;
  /** The CSS properties the target has no key for: not compared but counted, and a failure when the style holds one after all. */
  drops?: readonly string[];
}
/** @experimental */
export type ResolveRead = (files: Readonly<Record<string, string | Uint8Array>>, env: ReadEnv) => StyleReader;
/** A theme with components; the layers form's fixtures fit (`known` and `cellsPerPart` are that form's own and are not read). @experimental */
export interface ResolveFixture extends Fixture {
  /** Island children: built beside the theme, their parts not read (said in `skipped`). */
  islands?: LayersFixture["islands"];
  prefix?: string;
  /** Parts to read (`button.root`); default: every part of the model. */
  parts?: readonly string[];
}
/** @experimental */
export interface ResolveOptions {
  adapter: AdapterUnderTest;
  read: ResolveRead;
  /** Extra keys on the adapter's config instance. */
  instance?: Record<string, unknown>;
  /** Default: `resolveFixtures()`, the component themes of the layers form and one more. */
  fixtures?: readonly ResolveFixture[];
}
/** @experimental */
export interface ResolveFailure {
  fixture: string;
  part: string;
  context?: PartContext;
  property?: string;
  /** The model's value, as text; absent when the model sets nothing. */
  want?: string;
  /** The value the files give, as text; absent when they give none. */
  got?: string;
  message: string;
}
/** @experimental */
export interface ResolveReport {
  failures: ResolveFailure[];
  /** `parts`, `contexts`, `checks` (a property of a part in a context compared), `presenceOnly` (an `opaque` value), `contexts:<fixture>`, `checks:<fixture>`, and `skipped:<why>`. */
  counts: Record<string, number>;
  /** What was not compared, and why, with how many times. */
  skipped: string[];
}

// ---- values

type Unresolved = Extract<Resolved["value"], { kind: "unresolved"; expr: unknown }>;
type Known = Exclude<Resolved["value"], Unresolved>;
/** A structured value's `kind` is any string, so the type alone does not tell the two apart. */
const isUnresolved = (v: Resolved["value"]): v is Unresolved => v.kind === "unresolved";
/** The colour of a text, when it is one (`transparent`, `#336699`; not `currentcolor`). */
const colourOf = (text: string): Color | undefined => { try { return new Color(text); } catch { return undefined; } };
const LENGTHS = new Set(["px", "rem"]);

/** Where the files' value differs from the model's winner; undefined `why` when they agree. The token form's comparer, after what only a declaration has: text the model keeps as written, ms as a number, and `rem` beside `px`. */
function winnerDiffers(core: Core, property: string, value: Known, got: ReadValue, rootSize: number): { comparable: boolean; why?: string } {
  let want = value as { kind: string; value?: unknown; unit?: string; text?: string };
  // opaque css text is compared as text
  if (want.kind === "css") want = { kind: "string", value: want.text };
  const text = want.kind === "string" ? String(want.value) : undefined;
  let kind = want.kind;
  if (property === "fontFamily") kind = "fontFamily";
  else if (text !== undefined && /TimingFunction$/.test(property)) want = { kind: (kind = "easing"), value: text };
  else if (/(Duration|Delay)$/.test(property) && got.type === "time") {
    const ms = text?.match(/^(-?\d*\.?\d+)(ms|s)$/);
    if (want.kind === "number") want = { kind: "time", value: want.value };
    else if (ms) want = { kind: "time", value: Number(ms[1]) * (ms[2] === "s" ? 1000 : 1) };
  } else if (text !== undefined && got.type === "color") {
    const c = colourOf(text);
    if (c === undefined) return text.toLowerCase() === got.text.trim().toLowerCase() ? { comparable: true } : { comparable: true, why: "not the same text" };
    const why = colourDiffers(c, got.text, got.lossy);
    return { comparable: true, ...(why !== undefined && { why }) };
  } else if (want.kind === "number" && want.value === 0 && got.type === "length") want = { kind: "length", value: 0, unit: got.unit };
  // a target with no `rem` prints points: the two units are one length at the root font size
  else if (want.kind === "length" && got.type === "length" && want.unit !== got.unit && LENGTHS.has(want.unit!) && LENGTHS.has(got.unit)) {
    const n = want.value as number;
    want = { kind: "length", value: got.unit === "px" ? n * rootSize : n / rootSize, unit: got.unit };
  }
  return differs(core, want as unknown as EntryValue, kind, got);
}
/** A model value as a failure spells it. */
function wantText(core: Core, v: unknown): string {
  const x = v as { kind: string; value?: unknown; unit?: string; text?: string };
  if (x.kind === "color" && typeof x.value === "object") return core.spell(x.value as never, "oklch");
  if (x.kind === "css") return String(x.text);
  if (x.kind === "time") return `${String(x.value)}ms`;
  if (x.kind === "shadow" && Array.isArray(x.value)) return (x.value as Record<string, unknown>[]).map((l) => `{ ${Object.entries(l).map(([k, f]) => `${k}: ${typeof f === "object" && f !== null ? wantText(core, f) : String(f)}`).join(", ")} }`).join(", ");
  return typeof x.value === "object" ? JSON.stringify(x.value) : `${String(x.value)}${x.unit ?? ""}`;
}
/** A read value as a failure spells it. */
function gotText(v: ReadValue): string {
  switch (v.type) {
    case "length": return `${v.value}${v.unit}`;
    case "time": return `${v.value}ms`;
    case "number": return String(v.value);
    case "color":
    case "text": return v.text;
    case "easing": return "bezier" in v ? `cubic-bezier(${v.bezier.join(", ")})` : v.text;
    case "fontFamily": return v.names.join(", ");
    case "shadow": return v.layers.map((l) => `{ ${Object.entries(l).map(([k, f]) => `${k}: ${f}`).join(", ")} }`).join(", ");
    default: return "a value the reader does not read (opaque)";
  }
}

// ---- the run

/**
 * Runs the resolve form: each fixture is built once with the adapter, and every part read in every context (see the head of this file). An adapter whose `cascade` is not `"resolve"` is an error.
 * @experimental
 */
export async function resolveConformance({ adapter, read, instance = {}, fixtures }: ResolveOptions): Promise<ResolveReport> {
  const report: ResolveReport = { failures: [], counts: { parts: 0, contexts: 0, checks: 0, presenceOnly: 0 }, skipped: [] };
  const { failures, counts } = report;
  const caps = adapter.capabilities;
  for (const message of await capabilityFaults(adapter)) failures.push({ fixture: "-", part: "-", message });
  if (caps.cascade !== "resolve") {
    failures.push({ fixture: "-", part: "-", message: `adapter ${adapter.name} states cascade ${JSON.stringify(caps.cascade)}: this form compares the style per context of an adapter for a target with no cascade and needs "resolve"` });
    return report;
  }
  const count = (key: string, n = 1): void => { counts[key] = (counts[key] ?? 0) + n; };
  const skip = (why: string): void => count(`skipped:${why}`);
  // what the capabilities leave out is built with `skip`, as in the token form: core refuses the instance otherwise. The model the adapter gets, and so the oracle, is without those rules
  const userSkip = Array.isArray(instance["skip"]) ? (instance["skip"] as string[]) : [];
  const skipKinds = new Set([...FIRST_PARTY_KINDS.filter((k) => !caps.kinds.includes(k)), ...userSkip]);
  const conditions = ["state", "axis", "mode", "data", "aria", "at", "container", "within", "has", "env"].filter((k) => caps.conditions !== undefined && !(caps.conditions as readonly string[]).includes(k));
  const features = [...conditions, ...(caps.pseudoElements === false ? ["pseudoElements"] : [])];
  for (const f of features) report.skipped.push(`${f}: not in the adapter's capabilities, the rules that use it are built with skip and not read`);
  const skips = [...new Set([...skipKinds, ...features])];

  const reports = watchReports(adapter); // the codes it reports, against the ones it declares: said once, after the fixtures
  for (const fx of (fixtures ?? (await resolveFixtures())) as readonly ResolveFixture[]) {
    let given: { core: Core; model: ThemeModel; prefix: string; rootSize: number } | undefined;
    const watched = defineAdapter({ ...reports.adapter, print: (model, core, ctx) => { if (ctx.brand === undefined) given = { core, model, prefix: ctx.prefix, rootSize: ctx.rootSize }; return reports.adapter.print(model, core, ctx); } });
    const themes = fx.themes ?? (fx.islands && [{ name: "root", theme: fx.theme }, ...fx.islands.map((i) => ({ ...i, route: "island" }))]);
    const r = await build(fx.theme as never, { prefix: fx.prefix ?? "df", adapters: [{ use: watched, ...instance, ...(skips.length > 0 && { skip: skips }) }], ...(themes !== undefined && { themes }) } as never);
    const out = r.outputs[adapter.name] as Record<string, string | Uint8Array> | undefined;
    const errors = r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}: ${m.problem}`);
    if (given === undefined || out === undefined || errors.length > 0) {
      failures.push({ fixture: fx.name, part: "-", message: `the build failed: ${errors.join("; ") || "the adapter printed nothing"}` });
      continue;
    }
    const { core, model, prefix, rootSize } = given;
    const kinds = Object.fromEntries(model.tokens.map((t) => [t.path, t.kind]));
    const before = failures.length;
    // a reader that throws is a failure where it threw, and the run goes on
    const ask = <T>(what: string, at: { part: string; context?: PartContext }, get: () => T): { value: T } | undefined => {
      try { return { value: get() }; } catch (e) { failures.push({ fixture: fx.name, ...at, message: `${what} throws: ${(e instanceof Error ? e.message : String(e)).split("\n")[0]}` }); return undefined; }
    };
    const asked = ask("the reader (read or parts())", { part: "-" }, () => { const r = read(out, envOf(core, model, kinds, prefix, rootSize)); return { reader: r, printed: new Set(r.parts()) }; });
    if (asked === undefined) continue;
    const { reader, printed } = asked.value;
    const styleOf = (part: string, context: PartContext) => ask("style()", { part, context }, () => reader.style(part, context));
    const drops = new Set(reader.drops ?? []);
    const held = parts(model);
    if (held.length === 0) report.skipped.push(`${fx.name}: a theme with no component part, nothing to read`);
    for (const i of model.scopes ?? []) report.skipped.push(`${fx.name}: the parts inside the island ${i.name} are not read`);
    // a part with no rules is in no query of the model; the files may list it, with no style
    for (const p of printed) if (!held.includes(p) && Object.keys(styleOf(p, {})?.value ?? {}).length > 0) failures.push({ fixture: fx.name, part: p, context: {}, message: "the files give a style to a part the model has no rules for" });

    for (const part of held) {
      if (fx.parts !== undefined && !fx.parts.includes(part)) continue;
      const gap = uncovered(model, part)[0];
      if (gap !== undefined) { skip(`a part core's queries do not fully model, not read (${gap.reason})`); continue; }
      if (!printed.has(part)) { failures.push({ fixture: fx.name, part, message: "the part is not in the adapter's files" }); continue; }
      count("parts");
      for (const context of contextsOf(core, model, part, skip)) {
        count("contexts");
        count(`contexts:${fx.name}`);
        const got = styleOf(part, context);
        if (got === undefined) continue;
        const style = got.value;
        if (style === undefined) { failures.push({ fixture: fx.name, part, context, message: "the files list the part and give no style in this context" }); continue; }
        const fail = (property: string, message: string, want?: string, got?: string): void => { failures.push({ fixture: fx.name, part, context, property, ...(want !== undefined && { want }), ...(got !== undefined && { got }), message }); };
        const won = new Set<string>();
        for (const w of resolve(model, part, context)) {
          const { property, value } = w;
          won.add(property);
          // a component variable is how the web formats pass a value on: what reads it is compared, not the variable
          if (property.startsWith("--")) { skip("a component variable (the properties that read it are compared)"); continue; }
          const got = style[property];
          if (drops.has(property)) {
            if (got === undefined) skip(`a property the reader says the target drops (${property})`);
            else fail(property, `the reader lists it in drops, and the files give ${gotText(got)}`, isUnresolved(value) ? undefined : wantText(core, value), gotText(got));
            continue;
          }
          if (isUnresolved(value)) { skip(`a value core cannot give (${property}: ${value.expr.kind})`); continue; }
          const want = wantText(core, value);
          const from = `${w.source}${w.inherited ? ", inherited" : ""}`;
          if (got === undefined) {
            const kind = w.token && kinds[w.token.path];
            if (kind !== undefined && skipKinds.has(kind)) skip(`a value of the kind ${kind}, which the build leaves out (skip, or not in capabilities.kinds)`);
            else fail(property, `the files give no value, the model says ${want} (${from})`, want);
            continue;
          }
          const d = winnerDiffers(core, property, value, got, rootSize);
          if (!d.comparable) { count("presenceOnly"); continue; }
          count("checks");
          count(`checks:${fx.name}`);
          if (d.why !== undefined) fail(property, `the files give ${gotText(got)}, the model says ${want} (${from}): ${d.why}`, want, gotText(got));
        }
        for (const [property, got] of Object.entries(style)) if (got !== undefined && !won.has(property) && !property.startsWith("--")) fail(property, `the files give ${gotText(got)}, ${drops.has(property) ? "and the reader lists it in drops" : "the model sets nothing"}`, undefined, gotText(got));
      }
    }
    if (failures.length === before && counts[`contexts:${fx.name}`] !== undefined && counts[`checks:${fx.name}`] === undefined)
      failures.push({ fixture: fx.name, part: "-", message: "its parts were read and not one value was compared: the reader answers opaque, or lists in drops, everything the model gives a value (see skipped and counts.presenceOnly)" });
  }
  for (const message of reports.faults()) failures.push({ fixture: "-", part: "-", message });
  for (const [k, n] of Object.entries(counts)) if (k.startsWith("skipped:")) report.skipped.push(`${n} x ${k.slice(8)}`);
  return report;
}

/**
 * A report's failures as lines. One fault usually shows in many contexts: failures of one part and property with one message are one line, with the first context and how many more there are (`report.failures` has each).
 * @experimental
 */
export function resolveLines(report: ResolveReport): string[] {
  const groups = new Map<string, { first: ResolveFailure; n: number }>();
  for (const f of report.failures) {
    const key = JSON.stringify([f.fixture, f.part, f.property, f.message]);
    const g = groups.get(key);
    if (g === undefined) groups.set(key, { first: f, n: 1 });
    else g.n++;
  }
  return [...groups.values()].map(({ first: f, n }) => `${f.fixture} ${f.part}${f.context === undefined ? "" : ` ${contextText(f.context)}`}${f.property === undefined ? "" : ` ${f.property}`}: ${f.message}${n > 1 ? ` (and in ${n - 1} more context${n > 2 ? "s" : ""})` : ""}`);
}
