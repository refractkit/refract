// The literal and name pass (ADR 0002 decisions 4 and 7, ADR 0010 decision 4, ADR 0011 decision 10; plan M1.T2.S6, step 92b): what the shape check
// cannot say about a string, once the registry (step 90) and the tokens (step 89) are built. All faults come together, each once, at the place it is
// written, in the document order of the raw theme.
//   1. a literal that is a token path (`"colors.brand"` where a value is written)  -> `ref.literal-path`, with the `{ ref }` as the edit. A typed slot
//      (a length, an easing) says the same from the shape check (`literalPathText`, so one fault is one message); this pass is for the free-text
//      places (a `css` declaration, a join part, a string slot), and skips a path the shape check already reported (`options.shape`).
//   2. a literal with `var(` (any case)                                              -> `ref.literal-var`; the edit is `{ var }` for a string that is exactly one `var()`.
//   3. a generated name that is `DEFAULT`                                            -> `name.reserved` (a written `DEFAULT` child, `--_` in `{ var }`, the
//      kebab clashes of every name, are the grammar's: `RESERVED.tokenChild`, `varName`, `kebabUnique`).
//   4. a literal holding `{<existing path>}`                                         -> `ref.literal-braced` (warning), with the join as the edit in a `css` declaration.
//
//   5. a number in a `css` declaration (with `options.catalogue`, M1.T3.S9)          -> an angle property takes the unit (`rotate: 45` -> "45deg"), and a property whose kind is not
//      a number's (a colour, a shadow, an easing) takes none: one code, `value.kind-mismatch`. A block inside a token's value (a keyframe step) is its kind's check. What a number prints as (px, unitless bare, time ms, `letterSpacing` em, `fontSize` rem) is the printer's (`printCssNumber`).
//   6. a CSS property name that is none (`colr`, M2.6.T1.S6)                       -> `name.misspelled-property` with the near name, or `name.unknown-property` (warning) when none is near.
//
// Q599: `{ literal: "..." }` escapes the path rule AND the `var(` rule: the author said the text is text. The escape is found by the grammar's own mark
// (`literal-escaped`), never by a key name.
//
// How a literal is told from a path: by the grammar's marks (`reads: "literal"`, `valuesOf` in `refs.ts`): the string cases of a value (a token's value, a
// `css` declaration, a join part, a slot's keyword/length/easing string). A key, a name, a selector, a `$description` is not marked, so it is never
// compared. The comparison is the whole string, trimmed, against the token paths (the built tokens and the names their generators make); CSS text
// (`clamp(...)`, `4px solid`) never equals a path, since a path has no space or parenthesis. An alias string in JSON is a reference, not a literal.
// The spelling in a message follows the source: `ref("p")` for a TS theme, `{ "ref": "p" }` or the alias string for JSON (the grammar says which: a
// JSON theme's value strings read the alias; `options.source` overrides).
//
// A safe fix is the message's `edit` (`core/messages`): one per message, applying it passes the checks and applying it twice changes nothing. A fix that
// might change meaning is a `suggestion`: `var(--_x)` suggests `local("x")` and has no edit.
import { NUMBER_KINDS } from "../catalogue.js";
import type { Catalogue } from "../catalogue.js";
import { literalPathText } from "../grammar/values.js";
import type { Source } from "../grammar/values.js";
import { CSS_ANGLE, cssNumberProblem, UNITLESS } from "../kinds.js";
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Edit, Message, Suggestion } from "../messages/index.js";
import { formatPath } from "../schema/index.js";
import type { AnyNode } from "../schema/index.js";
import type { RawThemeInput } from "../types/index.js";
import { cssNameProblem } from "./css-names.js";
import { generatedNames } from "./generated.js";
import { cssOf, cssPropertiesOf, valuesOf } from "./refs.js";
import { tokenSlotsOf } from "./tokens.js";
import type { Context, Token } from "./types.js";
import { inDocumentOrder } from "./validate-refs.js";

export interface ValidateLiteralsOptions {
  /** The full raw-theme grammar the values are found in (`RawTheme` or `RawThemeJson`). */
  grammar: AnyNode;
  /** The spelling of a reference in a message: absent, the grammar says (JSON's value strings read the alias). */
  source?: Source;
  /** The shape check's messages, when it ran: a path it already reported (`ref.literal-path`) is not told twice. */
  shape?: readonly Message[];
  /** The published catalogue (`catalogueOf`): when given, a number in a `css` declaration is read against its property. */
  catalogue?: Catalogue;
  /** The config's `cssProperties`: property names the author says are real. */
  cssProperties?: readonly string[];
}
/** What the earlier passes built: `buildRegistry`'s context and `buildTokens`' tokens. */
export interface LiteralsBuilt {
  context: Context;
  tokens: readonly Token[];
}

const q = (s: string): string => JSON.stringify(s);
const msg = (code: Code, path: string, problem: string, fix: string, extra: { edit?: Edit; suggestions?: Suggestion[] } = {}): Message => ({
  code,
  level: CODES[code].level,
  path,
  problem,
  fix,
  ...(extra.edit && { edit: extra.edit }),
  ...(extra.suggestions && { suggestions: extra.suggestions }),
});

const BRACED = /\{[A-Za-z0-9][A-Za-z0-9_-]*(?:\.[A-Za-z0-9][A-Za-z0-9_-]*)*\}/g;
const ONE_VAR = /^var\(\s*(--[A-Za-z0-9_-]+)\s*(?:,\s*([^()]*?)\s*)?\)$/i;
const HAS_VAR = /var\(/i;
const TOPLESS_ALIAS = /^\{[^{}]*\}$/;

/**
 * Checks the literals of a built theme. `raw` is the merged, shape-checked raw theme; `built` is `buildRegistry`'s context and `buildTokens`'
 * tokens. Returns every message, in the document order of the raw theme.
 */
export function validateLiterals(raw: RawThemeInput, built: LiteralsBuilt, options: ValidateLiteralsOptions): Message[] {
  const theme = raw as unknown as Record<string, unknown>;
  const out: Message[] = [];

  // ---- the token paths: the tokens, and the names their generators make (a step, a harmony's colours)
  const slots = new Map(tokenSlotsOf(raw, options.grammar).map((f) => [`${f.domain}.${f.key}`, f.slot]));
  const paths = new Set<string>();
  const generated = new Map<string, string>(); // a generated path -> the token that makes it
  for (const t of built.tokens) {
    paths.add(t.path);
    for (const use of t.generators ?? [])
      for (const p of generatedNames(t, { ...use, source: t.path }, slots.get(t.path.split(".").slice(0, 2).join("."))).paths) {
        paths.add(p);
        if (!generated.has(p)) generated.set(p, t.source ?? t.path);
      }
  }
  const reported = new Set((options.shape ?? []).filter((m) => m.code === "ref.literal-path").map((m) => m.path));

  // ---- the strings the theme writes as values
  const places = valuesOf(theme, options.grammar);
  const source: Source = options.source ?? (places.some((v) => v.alias) ? "json" : "ts");
  for (const v of places) {
    if (v.escaped) continue; // Q599: { literal } is the author's word that the text is text
    const at = formatPath(v.path);
    if (v.kind === "var-name") continue; // `--_` is the grammar's (`varName`)
    const text = v.text.trim();
    if (HAS_VAR.test(text)) {
      const one = ONE_VAR.exec(text);
      const name = one?.[1];
      if (name !== undefined && name.startsWith("--_")) {
        out.push(
          msg("ref.literal-var", at, `${q(v.text)} is a literal with var(, and ${q(name)} is a variable the build generates`, `read a component variable with local(${q(name.slice(3))}), or a theme token with ref(); a literal prints as written`, {
            suggestions: [{ text: `local(${q(name.slice(3))}) in a component's declaration` }],
          }),
        );
        continue;
      }
      const to = one && name !== undefined ? { var: name, ...(one[2] !== undefined && { fallback: one[2] }) } : undefined;
      out.push(
        msg(
          "ref.literal-var",
          at,
          `${q(v.text)} is a literal with var(: a literal prints as written, so it would not follow the theme`,
          to
            ? `write { var: ${q(to.var)}${to.fallback !== undefined ? `, fallback: ${q(to.fallback)}` : ""} } (a theme token is ref("colors.brand"), a parent theme's is { external: "colors.brand" })`
            : 'write the variable as { var: "--name" } inside a join of the text and the parts; a theme token is ref("colors.brand"), a parent theme\'s is { external: "colors.brand" }',
          to ? { edit: { path: v.path, value: to } } : {},
        ),
      );
      continue;
    }
    if (paths.has(text)) {
      if (reported.has(at)) continue; // the shape check said it already
      const t = literalPathText(text, source);
      out.push(msg("ref.literal-path", at, t.problem, t.fix!, { edit: { path: v.path, value: (t.edit as { value: unknown }).value } }));
      continue;
    }
    const inside = (v.text.match(BRACED) ?? []).map((b) => b.slice(1, -1)).filter((p) => paths.has(p));
    if (inside.length > 0 && !TOPLESS_ALIAS.test(text)) {
      // the join: the text between the braces, and the references, in order
      const parts: unknown[] = [];
      let text = "";
      let rest = v.text;
      for (const m of v.text.match(BRACED) ?? []) {
        const k = rest.indexOf(m);
        text += rest.slice(0, k);
        const p = m.slice(1, -1);
        if (paths.has(p)) {
          if (text !== "") parts.push(text);
          text = "";
          parts.push({ ref: p });
        } else text += m;
        rest = rest.slice(k + m.length);
      }
      if (text + rest !== "") parts.push(text + rest);
      const shown = `{ join: [${parts.map((x) => (typeof x === "string" ? q(x) : source === "ts" ? `ref(${q((x as { ref: string }).ref)})` : JSON.stringify(x))).join(", ")}] }`;
      // a join is a value of every `css` declaration; elsewhere the slot decides, so only the text is offered
      const inCss = v.path.length >= 2 && v.path[v.path.length - 2] === "css";
      out.push(
        msg("ref.literal-braced", at, `${q(v.text)} holds ${inside.map((p) => q(`{${p}}`)).join(", ")}, which a literal prints with its braces`, `write ${shown}`, inCss ? { edit: { path: v.path, value: { join: parts } } } : {}),
      );
    }
  }

  // ---- a number in `css`: an angle needs its unit, and a property that is not a number's takes none
  if (options.catalogue) {
    const told = new Set((options.shape ?? []).map((m) => m.path));
    const sources = built.tokens.map((t) => `${t.source ?? t.path}.`);
    const inToken = (at: string): boolean => sources.some((p) => at.startsWith(p));
    for (const d of cssOf(theme, options.grammar))
      for (const [property, v] of Object.entries(d.value))
        for (const [x, path] of Array.isArray(v) ? v.map((y, i): [unknown, (string | number)[]] => [y, [...d.path, property, i]]) : [[v, [...d.path, property]] as [unknown, (string | number)[]]]) {
          const at = formatPath(path);
          if (typeof x !== "number" || told.has(at)) continue;
          if (inToken(at)) continue; // a block inside a token's value (a keyframe step) is checked by the token's kind
          const kind = options.catalogue.entries[property]?.kind;
          if (property in CSS_ANGLE) out.push(msg("value.kind-mismatch", at, `${property} takes an angle with its unit, not a number`, `write ${property}: ${JSON.stringify(`${x}deg`)}`));
          else if (cssNumberProblem(property)) out.push(msg("value.kind-mismatch", at, cssNumberProblem(property)!.problem, cssNumberProblem(property)!.fix));
          else if (kind !== undefined && !NUMBER_KINDS.includes(kind)) out.push(msg("value.kind-mismatch", at, `${property} takes a ${kind}, not a number`, `write ${property} as a string, or read a ${kind} token with ref()`));
          // a property the catalogue lists with keywords and no kind (`display`) takes a keyword; React's unitless names take numbers
          else if (kind === undefined && !UNITLESS.has(property) && Object.keys(options.catalogue.entries[property]?.keywords ?? {}).length > 0) {
            const words = [...new Set(Object.values(options.catalogue.entries[property]!.keywords!))];
            out.push(msg("value.kind-mismatch", at, `${property} takes a keyword, not a number`, `write ${property} as one of its keywords: ${words.slice(0, 6).map((w) => JSON.stringify(w)).join(", ")}${words.length > 6 ? ", …" : ""}`));
          }
        }
  }

  // ---- a CSS property name nobody knows: a near one is a typo, and the browser would drop the line without a word
  for (const p of cssPropertiesOf(theme, options.grammar)) {
    // an at-rule (`@page`, `@font-face`) has descriptors of its own
    if (p.path[0] === "globals" && String(p.path[2]).startsWith("@")) continue;
    const wrong = cssNameProblem(p.name, options.cssProperties, !p.key);
    if (wrong !== undefined) out.push(msg(wrong.code, formatPath(p.path), wrong.problem, wrong.fix));
  }

  // ---- DEFAULT as a generated name (a ladder's label, a scale's step): the written ones are the grammar's (`RESERVED.tokenChild`)
  const told = new Set<string>();
  for (const [p, owner] of generated) {
    const segs = p.split(".");
    if (segs.slice(2).includes("DEFAULT") && !told.has(`${owner}|${p}`)) {
      told.add(`${owner}|${p}`);
      out.push(msg("name.reserved", owner, `the generated name ${q(p)} uses "DEFAULT", which the printed trees keep for a parent token's own value`, "rename the label or the step that makes it"));
    }
  }

  return inDocumentOrder(theme, out);
}
