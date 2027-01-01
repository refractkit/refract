// M1.T5.S8: a part rule's declaration lines, with its mode-dependent declarations as generated variables (ADR 0003 decision 5): `--_<prefix>-<component>-<part>-<property>[-<condition>]: <toggle
// expression>` declared where the declaration sits, then `<property>: var(--_…)`. The rule's selector is `printPartRule`'s; writing rules into layer files is T6's.
import { cssPropertyName } from "./css-names.js";
import { componentVarName, mixinVarName, partVarName } from "@refractkit/core/adapter";
import type { Core, Declaration, Expr, Rule, ThemeModel, Varying } from "@refractkit/core/adapter";
import { exprText } from "./expression.js";
import type { Names } from "./expression.js";
import { declarationLine, printedDeclaration } from "./emit.js";
import type { PrintedDeclaration } from "./emit.js";
import { defaultOf, isLive, readableNote, resolvedText, seedUnitOf, toggleExpression } from "./tokens.js";
import type { ModeRef } from "./tokens.js";

/**
 * The properties the printed floor needs prefixed (the base, Chrome and Edge 111, Safari 15.4, Firefox 113, or higher), by the prefix: the property's own name behind it. The list is what Lightning CSS 1.32 adds at the base
 * and at each feature's line for the properties a theme can set; `packages/browser-tests/test/floor-data.test.ts` runs Lightning over a list of properties and fails for a same-name twin it adds that is missing here (vendor included).
 * The allow-list test flags a property from this table printed without its prefixed twin. Not twinned, because Lightning rewrites their values or names: `mask-composite`, `mask-mode`, `mask-border*` (below and in that test).
 */
export const PREFIXED: Readonly<Record<string, string>> = {
  "user-select": "-webkit-",
  "print-color-adjust": "-webkit-",
  "box-decoration-break": "-webkit-",
  "text-size-adjust": "-moz-",
  "backdrop-filter": "-webkit-",
  hyphens: "-webkit-",
  "background-clip": "-webkit-",
  mask: "-webkit-",
  "mask-image": "-webkit-",
  "mask-position": "-webkit-",
  "mask-size": "-webkit-",
  "mask-repeat": "-webkit-",
  "mask-origin": "-webkit-",
  "mask-clip": "-webkit-",
};
/** A property's declarations: the prefixed twin first (the unprefixed one wins where both are known), then the property; `note` follows each. */
const withPrefix = (property: string, value: string, note = ""): PrintedDeclaration[] => {
  const prefix = PREFIXED[property];
  return (prefix === undefined ? [property] : [`${prefix}${property}`, property]).map((p) => printedDeclaration(p, value, note));
};

/** A declaration's printed property: a component variable (`--components.card.pad`) by `componentVarName`, a mixin's (`--components.mixins.box.line`) by `mixinVarName`, a CSS property in kebab case, a vendor prefix with its leading dash (`WebkitLineClamp` is `-webkit-line-clamp`). */
function propertyText(property: string, component: string, prefix: string): string {
  if (!property.startsWith("--")) return cssPropertyName(property);
  const p = property.slice(2).split(".");
  return p[1] === "mixins" ? mixinVarName(p[2]!, p.slice(3).join("."), { prefix }) : componentVarName(component, p.slice(2).join("."), { prefix });
}
/** The name segment of a varying property (core's `varyingName`): a CSS property as written, a component variable's name, a mixin variable as `<mixin>-<name>`. */
const nameOf = (property: string): string => {
  if (!property.startsWith("--")) return property;
  const p = property.slice(2).split(".");
  return p[1] === "mixins" ? `${p[2]}-${p.slice(3).join("-")}` : p.slice(2).join("-");
};

/** What a `readable` comment says: the text, whether it is computed from a live seed (`≈`), and the component variables it was read at (`--df-avatar-status: 6px`: the note then names its inputs). */
interface Resolved {
  text: string;
  live: boolean;
  inputs?: readonly string[];
}
/** The part a join is read in: a component variable's own part is looked up first. */
interface Reader {
  owner: string;
  part?: string;
}

/** A `join` of written CSS and references (`calc(-1 * ` + a token + `)`): the references as the values the model gives them, every `calc()` of one operation folded to its result (`calc(-1 * 1px)` is `-1px`, `calc(1px + 1px)` is `2px`); any other calc stays as the substituted text (a number written `1e1` is not folded). A component variable it reads is its default, named in `inputs`. Undefined when a part is neither. */
function joined(args: readonly Expr[], model: ThemeModel, core: Core, n: Names, depth = 0, reader?: Reader): Resolved | undefined {
  let text = "";
  let live = false;
  const inputs: string[] = [];
  for (const a of args) {
    const lit = a.kind === "literal" ? (a.value as unknown as { kind: string; text?: string }) : undefined;
    if (lit?.kind === "css" && typeof lit.text === "string") text += lit.text;
    else if (a.kind === "ref") {
      const r = leafOf(a, model, core, n);
      if (r === undefined) return undefined;
      text += r.text;
      live ||= r.live;
    } else if (a.kind === "local") {
      // a component variable moves (an axis, a state, a script sets it): the value read at its default, with the variable and its default named
      const r = localDefault(a.path, model, core, n, depth, reader);
      if (r === undefined) return undefined;
      text += r.text;
      live ||= r.live;
      const p = a.path.split(".");
      inputs.push(...(r.inputs ?? []), `${propertyText(`--${a.path}`, p[1]!, n.prefix)}: ${r.text}`);
    } else return undefined;
  }
  return { text: foldCalcs(text), live, ...(inputs.length > 0 && { inputs: [...new Set(inputs)] }) };
}

/**
 * What a component variable (`{ local }`, `components.slider.from`) is declared as at the defaults, read as `leafOf` reads a value. The declaration that holds there: the reading part's own, then the rule at an axis's `$default`, then the owner's base rule.
 * A variable only a conditional rule declares (a state, a mode, a non-default axis value) has no value at rest, and one a mode varies has none here: no note (undefined).
 */
function localDefault(path: string, model: ThemeModel, core: Core, n: Names, depth: number, reader?: Reader): Resolved | undefined {
  if (depth > 4) return undefined;
  const owner = model.context.axes;
  const declared = model.rules.flatMap((r) => r.declarations.filter((d) => d.property === `--${path}`).map((d) => ({ r, d })));
  if (declared.some(({ r }) => r.condition.mode !== undefined)) return undefined;
  const kind = (r: Rule): "base" | "axis" | "other" => {
    const keys = Object.entries(r.condition).filter(([, v]) => v !== undefined).map(([k]) => k);
    if (keys.length === 0) return "base";
    const axes = owner[r.owner.path] ?? {};
    const at = r.condition.axis ?? {};
    return keys.length === 1 && keys[0] === "axis" && Object.entries(at).every(([a, v]) => axes[a]?.default !== undefined && String(axes[a]!.default) === v) ? "axis" : "other";
  };
  const own = (r: Rule): boolean => reader !== undefined && r.owner.path === reader.owner && (r.part ?? "root") === (reader.part ?? "root");
  const rank = (x: { r: Rule }): number => (own(x.r) ? 0 : 2) + (kind(x.r) === "axis" ? 0 : 1);
  const live = declared.filter(({ r }) => kind(r) !== "other").sort((a, b) => rank(a) - rank(b) || b.r.order - a.r.order);
  const at = live[0];
  if (at === undefined) return undefined;
  const v = at.d.value;
  const inner: Reader = { owner: at.r.owner.path, ...(at.r.part !== undefined && { part: at.r.part }) };
  return v.kind === "derive" && v.fn === "join" ? joined(v.args, model, core, n, depth + 1, inner) : leafOf(v, model, core, n);
}

/** Every `calc()` of one operation inside a text folded to its result, innermost first (`color-mix(…, calc(0.6 * 100%), …)` reads `… 60%, …`). */
function foldCalcs(text: string): string {
  let out = text;
  for (let i = 0; i < 8; i++) {
    const next = out.replace(/calc\([^()]*\)/g, (m) => foldCalc(m) ?? m);
    if (next === out) break;
    out = next;
  }
  return out;
}

/** `calc(<n><u> <op> <n><u>)` of two plain numbers folded to its result: `*` with at most one unit, `/` by a unitless number, `+` and `-` over one unit and with white space on both sides (CSS needs it: `calc(1px -1px)` is invalid and stays as written). Undefined for any other calc (a number written `1e1`, mixed units, a nested function). */
function foldCalc(text: string): string | undefined {
  const m = /^calc\(\s*(-?\d*\.?\d+)([a-z%]*)(?:\s*([*/])\s*|\s+([+-])\s+)(-?\d*\.?\d+)([a-z%]*)\s*\)$/.exec(text);
  if (m === null) return undefined;
  const [x, ux, op, y, uy] = [Number(m[1]), m[2]!, (m[3] ?? m[4])!, Number(m[5]), m[6]!];
  let value: number;
  let unit: string;
  if (op === "*" && (ux === "" || uy === "")) [value, unit] = [x * y, ux + uy];
  else if (op === "/" && uy === "" && y !== 0) [value, unit] = [x / y, ux];
  else if ((op === "+" || op === "-") && ux === uy) [value, unit] = [op === "+" ? x + y : x - y, ux];
  else return undefined;
  return `${Math.round(value * 1e6) / 1e6}${unit}`;
}

/** What a toggle's leaf resolves to at the modes' defaults, from the model: a reference as the entry the model gives (a colour as the sheet prints it, a keyword, a length), a literal as written, a join as `joined`. Undefined for any other expression (core resolves none). */
function leafOf(e: Expr, model: ThemeModel, core: Core, n: Names): Resolved | undefined {
  if (e.kind === "ref") {
    const entry = core.entryAt(model, e.path);
    const text = resolvedText(entry, { ...n, seedUnit: (p) => seedUnitOf(model, core, p) });
    return text === undefined ? undefined : { text, live: isLive(entry) };
  }
  if (e.kind === "literal") {
    try {
      return { text: exprText(e, n), live: false };
    } catch {
      return undefined;
    }
  }
  return e.kind === "derive" && e.fn === "join" ? joined(e.args, model, core, n) : undefined;
}

/** The lines of a part rule or a global element's (no indentation), the varying pairs at their places. */
export function partDeclarations(rule: Rule, model: ThemeModel, core: Core, n: Names): string[] {
  return declarationsOf(rule, model, core, n).map((d) => declarationLine(d));
}

/** `partDeclarations` as data. */
export function declarationsOf(rule: Rule, model: ThemeModel, core: Core, n: Names): PrintedDeclaration[] {
  const component = rule.owner.kind === "global" ? "" : rule.owner.path.replace(/^components\./, "");
  const part = rule.part ?? "root";
  const prefix = n.prefix;
  // `readable`: after an expression's semicolon, the value it resolves to (Q1043); nothing when the model cannot give one
  const note = (r: Resolved | undefined, printed: string): string => (n.readable !== true || r === undefined ? "" : readableNote(r.text, printed, r.live, r.inputs));
  const line = (d: Declaration): PrintedDeclaration[] => {
    const text = exprText(d.value, n);
    return withPrefix(propertyText(d.property, component, prefix), text, note(d.value.kind === "derive" && d.value.fn === "join" ? joined(d.value.args, model, core, n, 0, { owner: rule.owner.path, ...(rule.part !== undefined && { part: rule.part }) }) : undefined, text));
  };
  // a global element's variable is named by the hash of its selector (`--_<prefix>-g-<hash>-<property>`, C27); `g` is a reserved component name, so it cannot meet a part's
  const name = (v: Varying, suffix: string): string => v.hash !== undefined ? partVarName("g", v.hash, nameOf(v.property), { prefix, ...(suffix !== "" && { condition: suffix }) }) : partVarName(component, part, nameOf(v.property), { prefix, ...(suffix !== "" && { condition: suffix }) });
  const pair = (v: Varying): PrintedDeclaration[] => {
    const modes: ModeRef[] = v.modes.map((m) => ({ name: m, info: model.context.modes[m]! }));
    const expression = toggleExpression(core, prefix, modes, {}, (combo) => {
      const leaf = core.varyingAt(v, combo);
      // an unlisted leaf reads a variable nothing declares: the variable is then guaranteed-invalid there (WebKit keeps the word `initial` as text when a toggle stands before it), and the declaration's own fallback `revert-layer` applies (Q890; a bare `revert-layer` in the variable never reaches the property)
      return leaf.kind === "value" ? exprText(leaf.value, n) : leaf.kind === "fallback" ? `var(${name(v, leaf.suffix)})` : "var(--_)";
    });
    const variable = name(v, v.suffix);
    // the value at the modes' defaults: an unlisted leaf there is `initial`, which reads `unset`; a fallback to another variable has no value of its own here, so no comment
    const at = n.readable === true && v.modes.length > 0 ? core.varyingAt(v, Object.fromEntries(v.modes.map((m) => [m, defaultOf(model.context.modes[m]!)]))) : undefined;
    const r = at?.kind === "value" ? leafOf(at.value, model, core, n) : at?.kind === "unlisted" ? { text: "unset", live: false } : undefined;
    return [printedDeclaration(variable, expression, note(r, expression)), ...withPrefix(propertyText(v.property, component, prefix), `var(${variable}${v.unlisted ? ", revert-layer" : ""})`)];
  };
  const out: PrintedDeclaration[] = [];
  const varying = rule.varying ?? [];
  rule.declarations.forEach((d, i) => {
    for (const v of varying) if (v.at === i) out.push(...pair(v));
    out.push(...line(d));
  });
  for (const v of varying) if (v.at >= rule.declarations.length) out.push(...pair(v));
  return out;
}

const TYPOGRAPHY = "typography.mixins.";
/** Each typography preset's base declarations (property -> value), what it `use`s folded in first (the later writer wins and takes the later place). What it has under a state, a mode or a width is not in it. */
export function typographyPresets(model: ThemeModel, core: Core, n: Names): Map<string, Map<string, string>> {
  const mixins = model.rules.filter((r) => r.owner.kind === "mixin");
  const plain = mixins.filter((r) => Object.keys(r.condition).length === 0);
  const base = new Map(plain.map((r) => [r.owner.path, r] as const));
  const used = new Map<string, string[]>();
  for (const r of plain) used.set(r.owner.path, [...(used.get(r.owner.path) ?? []), ...(r.use ?? [])]);
  const fold = (path: string, into: Map<string, string>, seen: ReadonlySet<string>): Map<string, string> => {
    if (seen.has(path)) return into;
    for (const u of used.get(path) ?? []) fold(u, into, new Set([...seen, path]));
    const rule = base.get(path);
    if (rule !== undefined)
      for (const line of partDeclarations({ ...rule, varying: [] }, model, core, n)) {
        const at = line.indexOf(": ");
        into.delete(line.slice(0, at));
        into.set(line.slice(0, at), line.slice(at + 2, -1));
      }
    return into;
  };
  const presets = [...new Set(mixins.map((r) => r.owner.path).filter((p) => p.startsWith(TYPOGRAPHY)))];
  return new Map(presets.map((p) => [p.slice(TYPOGRAPHY.length), fold(p, new Map(), new Set())]));
}
