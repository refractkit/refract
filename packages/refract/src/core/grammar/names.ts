// Name rules (A0002.4): the charset, the reserved names per position (the whole table, as data), the name node.
import { kebab } from "../names/index.js";
import { str } from "../schema/builder.js";
import type { IssueText, Path, StrNode } from "../schema/builder.js";
import type { Code } from "../messages/codes.js";
import { AXIS_OUTPUT_NAMES, COLOUR_CHILD_NAMES, COLOUR_TOKEN_NAMES, DOMAIN_TOKEN_NAMES, MIXINS_NAMES, SCALE_SEED_CHILD_NAMES, SC_EXPORT_NAMES, SC_EXPORT_WHY, SCSS_MEMBER_WHY, SCSS_MIXIN_NAMES, SCSS_VARIABLE_NAMES, SCSS_VARIABLE_WHY, VALUE_FORM_NAMES } from "./reserved-names.js";

export interface ReservedRow {
  names: readonly string[];
  why: string;
  /** Per-name text: what to write instead, with the intended form. The problem is a statement, the fix an instruction. */
  messages?: Readonly<Record<string, { problem: string; fix: string; code?: Code }>>;
  /** The row names the fields of a structured kind: a child holding one of them but not the kind's required key gets that field's message (`messages` may name more fields than `names` reserves). */
  field?: true;
  /** What a value of the structured kind is called in a message ("shadow layer"); default: the kind. */
  noun?: string;
  /** The names are a domain's own settings (typography's `fontFaces`): refused as a child, an entry and an `at` key too. */
  root?: true;
  /** A condition on the row (a note, not enforced here). */
  conditional?: string;
}

const own = (name: string, what: string, example: string) => ({ problem: `"${name}" is ${what}`, fix: `name the token and put ${name} inside it (${example})` });
const valueForm = (name: string, example: string) => ({ problem: `"${name}" makes its parent a value`, fix: `name the token and put ${name} inside it (${example})` });
/** The sentence every output-reserved fix ends with. */
export const HOLDS_IN_EVERY_BUILD = "this holds in every build, so adding an adapter later never breaks the theme";
const COLOR = 'colors.accent: { palette: "violet", base: 400 }';

/** The reserved-names table, one row per position. `everyName` applies to every name node; the others are wired at their position. */
export const RESERVED = {
  /** A token or child name in a domain. */
  domainToken: {
    names: DOMAIN_TOKEN_NAMES,
    why: "a grammar key at that position",
    messages: {
      base: own("base", "a token's value key", 'colors.brand: { base: "#0a5" }'),
      scale: own("scale", "a token's own key", 'typography.fontSize: { scale: "major-third" }'),
      unit: own("unit", "a token's own key", 'layout.spacing: { base: 4, unit: "rem" }'),
      ladder: own("ladder", "a token's own key", 'colors.brand: { ladder: "#0a5" }'),
      modes: own("modes", "a token's own key", 'colors.surface: { modes: { theme: { dark: "#111" } } }'),
      when: own("when", "a token's own key", "layout.gutters: { at: { md: 24 } }"),
      at: own("at", "a token's own key", "layout.gutters: { at: { md: 24 } }"),
      live: own("live", "a token's own key", 'colors.brand: { base: "#0a5", live: true }'),
      default: { problem: '"default" is reserved inside a domain', fix: "pick a name for what it is (colors.text, layout.spacing.md)" },
    },
  },
  /** A child name of a token (not a domain's own key: `colors.DEFAULT` is no child). `DEFAULT` is the key a token that is also a parent keeps its own value under in the printed trees; `default` is the domain row's. */
  tokenChild: {
    names: ["DEFAULT"],
    why: "the key a parent token keeps its own value under in the printed trees",
    messages: { DEFAULT: { problem: '"DEFAULT" is reserved: the printed trees keep a parent token\'s own value under that key', fix: "name the child for what it is (colors.accent.hover, layout.spacing.md)" } },
  },
  /** On colour tokens only. */
  colorToken: {
    names: COLOUR_TOKEN_NAMES,
    why: "a grammar key at that position",
    messages: { palette: own("palette", "a colour token's own key", COLOR), step: own("step", "a colour token's own key", COLOR), harmony: { problem: '"harmony" is a colour token\'s own key', fix: 'write it on the token, beside its base (colors.brand: { base: "#0a5", harmony: "complement" }); the members follow the token\'s modes, so a mode entry has none of its own' } },
  },
  /** In every domain: a value-form key would make its parent a value. */
  valueForm: {
    names: VALUE_FORM_NAMES,
    why: "a value-form key would make its parent a value",
    messages: {
      ref: valueForm("ref", 'colors.accent: { ref: "colors.violet.400" } is a token named accent'),
      modifiers: valueForm("modifiers", 'colors.accent: { ref: "colors.violet.400", modifiers: [{ alpha: 0.5 }] }'),
      join: valueForm("join", 'layout.offset: { join: ["calc(-1 * ", { ref: "borders.width.thin" }, ")"] }'),
      external: valueForm("external", 'colors.accent: { external: "colors.brand" }'),
      var: valueForm("var", 'colors.surface: { var: "--mat-sys-bg" }'),
      literal: valueForm("literal", 'colors.mark: { literal: "{draft}" } is a token named mark'),
      local: { problem: '"local" makes its parent a value', fix: 'rename the token; local() reads a component variable and is written only in a component\'s declarations (padding: local("pad"))' },
    },
  },
  /** Every name node, at every position. */
  everyName: { names: ["__proto__", "constructor", "prototype"], why: "a program reads a theme through plain objects" },
  /** A child name of a colour token. `colors.on` as a token is an ordinary name. */
  colorChild: { names: COLOUR_CHILD_NAMES, why: "the colour extra", messages: { on: own("on", "a colour token's own key", 'colors.brand: { base: "#0a5", on: "#fff" }') } },
  /** A token name in a domain (the domain's mixins key; a prop of the domain, so the clash rule covers it). */
  mixins: { names: MIXINS_NAMES, why: "the domain's mixins key" },
  /** A child of a scale seed. */
  scaleSeedChild: {
    names: SCALE_SEED_CHILD_NAMES,
    why: "a generated child token of a live scale",
    messages: {
      ratio: { problem: '"ratio" is generated: a live scale makes the child token ratio from the scale, and no token of that name is written', fix: 'write the ratio in the scale (scale: { ratio: 1.5 }, or scale: "perfect-fifth"): the scale.ratio key is the input, the token is generated' },
      px: { problem: '"px" is generated: a live scale that rounds makes the child token px from the base, and no token of that name is written', fix: "write the base (base: 16): the px token holds it as unitless px" },
    },
  },
  /** An axis name. */
  axis: {
    names: ["theme", "as", "className", "style", "children", "ref", "key", "overrides", "instance", "forwardedAs", "css"],
    why: "a helper or component prop (`forwardedAs` and `css` are styled-components props)",
    messages: Object.fromEntries(["forwardedAs", "css"].map((n) => [n, { problem: `"${n}" is reserved: it is a styled-components prop, so an axis of that name could not be passed to a component`, fix: `name the axis for what it chooses (kind, tone); ${HOLDS_IN_EVERY_BUILD}` }])),
  },
  /** An axis name, beside `axis`: the SCSS part mixins take it as their argument (`$unlayered`). */
  axisOutput: {
    names: AXIS_OUTPUT_NAMES,
    why: "the argument of the SCSS part mixins (`$unlayered`)",
    messages: { unlayered: { problem: '"unlayered" is reserved: the SCSS part mixins take $unlayered as an argument, so an axis of that name could not be passed', fix: "name the axis for what it does (layered, cascade); this holds in every build, so adding an adapter later never breaks the theme" } },
  },
  /** A token whose printed name (without the prefix) is a variable of the SCSS module: `$tokens` would be the token's variable and the module's map at once. */
  scssVariable: { names: SCSS_VARIABLE_NAMES, why: SCSS_VARIABLE_WHY },
  /** A component or part whose anchor name (without the prefix) is a mixin of the SCSS module: the part mixin `@include df.<anchor>` would be that member. */
  scssMember: { names: SCSS_MIXIN_NAMES, why: SCSS_MEMBER_WHY },
  /** A component or part whose styled-components export is an export of the module itself (`GlobalStyle`, `globalStyles`, `theme`, ...). */
  scExport: { names: SC_EXPORT_NAMES, why: SC_EXPORT_WHY },
  /** A mode name. */
  mode: { names: ["brand", "group", "theme"], why: "the generated brand mode; the attribute that marks a group (`data-<prefix>-group`); `theme` only for the theme mode (the one that declares `scheme`)", conditional: "`theme` is reserved only for a mode that is not the theme mode" },
  /** An axis-value or state map key. */
  axisValueKey: { names: ["$default", "$part", "$responsive"], why: "the axis long form's settings" },
  /** A step name. */
  step: { names: ["curve", "ratio", "factors", "steps", "anchor", "precision"], why: "a scale parameter" },
  /** A step name, beside `step`: `px` and `fluid` are the generated children of a live scale seed (`ratio` is in `step`). */
  scaleStep: { names: ["px", "fluid"], why: "a scale parameter: a generated child of a live scale" },
  /** A step name, beside `step`: `at` holds the scale's pins, so no step is named `at`. */
  scaleAt: { names: ["at"], why: "the pins of the scale (scale: { at: { lg: 20 } })" },
} as const satisfies Record<string, ReservedRow>;

export interface NameOptions {
  /** A message of the position's own for a name the charset refuses (a breakpoint key that is a container query): undefined for the plain `name.invalid` text. */
  invalid?: (v: string) => IssueText | undefined;
  /** Rows of reserved names; a name in one is `name.reserved`, with the row's why. */
  reserved?: readonly ReservedRow[];
  /** A message of the position's own for a reserved name (a key the slot doesn't take): returns undefined for the row's text. */
  denied?: (v: string, path: Path) => IssueText | undefined;
}

export const invalid = (v: string): IssueText => {
  if (v === "") return { problem: "a name is not empty", fix: "write a name", code: "name.invalid" };
  if (v === "$type" || v === "$value") return { problem: `"${v}" is a DTCG key, not raw-theme grammar`, fix: "import a DTCG file with refract import, or write the token in the raw theme's form", code: "name.invalid" };
  if (v === "$description" || v === "$extensions")
    return { problem: `${v} is not allowed here`, fix: "metadata sits on the top level, a domain, a token or a child in token form; move it there", code: "name.invalid" };
  if (v === "$new" || v === "$replace") return { problem: `${v} is not allowed here`, fix: "markers go on a token, a token child, a component, a part, a mixin or an axis value", code: "name.invalid" };
  if (v.startsWith("$")) return { problem: `"${v}" is not a metadata key`, fix: "metadata keys are $description and $extensions", code: "name.invalid" };
  if (v.includes(".")) return { problem: "names have no dots", fix: `write ${JSON.stringify(v.replace(/\./g, "-"))}`, code: "name.invalid" };
  if (/^[_-][A-Za-z0-9_-]*$/.test(v)) return { problem: `${JSON.stringify(v)} starts with "${v[0]!}"`, fix: "a name starts with a letter or digit", code: "name.invalid" };
  return { problem: 'a name is letters, digits, "-" and "_"', fix: "rename it", code: "name.invalid" };
};

/** A name node: letters, digits, `-`, `_`, starting with a letter or digit; not reserved at its position (kebab forms compared). */
export function name(o: NameOptions = {}): StrNode {
  const rows = [RESERVED.everyName, ...(o.reserved ?? [])] as readonly ReservedRow[];
  // `DEFAULT` is its own key (the child row's), not `default` (the domain row's): it is the key a token that is also a parent keeps its value under (ADR 0010 decision 4)
  const key = (n: string): string => (n === "DEFAULT" ? n : kebab(n));
  const why = new Map<string, { name: string; why: string; msg?: { problem: string; fix: string; code?: Code } }>();
  for (const r of rows) for (const n of r.names) if (!why.has(key(n))) why.set(key(n), { name: n, why: r.why, msg: r.messages?.[n] });
  // a name written exactly as a reserved one is answered with that row (`DEFAULT` beside `default`: the kebab form is one, the wording is per spelling)
  const exact = new Map<string, { name: string; why: string; msg?: { problem: string; fix: string; code?: Code } }>();
  for (const r of rows) for (const n of r.names) if (!exact.has(n)) exact.set(n, { name: n, why: r.why, msg: r.messages?.[n] });
  return str({
    pattern: /^[A-Za-z0-9][A-Za-z0-9_-]*$/,
    what: "a name",
    patternMsg: (v) => o.invalid?.(v) ?? invalid(v),
    notIn: rows.flatMap((r) => r.names),
    notInBy: key,
    notInMsg(v: string, path: Path): IssueText {
      const own = o.denied?.(v, path);
      if (own) return own;
      const hit = exact.get(v) ?? why.get(key(v))!;
      const written = JSON.stringify(v);
      const canon = JSON.stringify(hit.name);
      if (!hit.msg) return { problem: v === hit.name ? `${written} is reserved here: ${hit.why}` : `${written} prints as ${canon}, which is reserved here: ${hit.why}`, fix: "rename it", code: "name.reserved" };
      const problem = v === hit.name ? hit.msg.problem : hit.msg.problem.replace(canon, `${written} (the name ${canon})`);
      return { problem, fix: hit.msg.fix, code: hit.msg.code ?? "name.reserved" };
    },
  });
}

/** A token or child name in a domain's slot; a slot adds rows of its own (the colour extras `palette`, `step`, `harmony`). */
export const tokenName = (extra: readonly ReservedRow[] = [], denied?: NameOptions["denied"]): StrNode => name({ reserved: [RESERVED.domainToken, RESERVED.valueForm, ...extra], ...(denied && { denied }) });
