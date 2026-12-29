// `@refractkit/core/query` (step 152): read a finished theme for a tool (the audit command, the MCP server, an editor plugin): which
// declarations a component part ends up with in a context, where each came from, every context the part distinguishes, and the colour
// pairings with their WCAG 2 and APCA contrast. A superset of the queries an adapter gets on `core` (ADR 0010 decision 10, ADR 0011
// decision 1). @experimental Until M2.1: a change ships in a 0.2.x patch with a changelog note.
//
//   import { build } from "@refractkit/core/build";
//   import { parts, resolve, checks } from "@refractkit/core/query";
//   const { model, messages } = await build(theme, config);
//   if (model) {
//     parts(model);                                          // ["button.root", "button.icon", …]
//     resolve(model, "button.root", { states: ["hover"], axes: { kind: "soft" } });  // [{ property, value, source, inherited? }, …]
//     checks(model);                                         // [{ part, context, text, background, wcag2, apca }, …]
//   }
//
// A part is named `component.part` (`button` alone is the root). A context gives what holds on the element (`states`, `axes`, `aria`,
// `data`, `modes`, `width`, `containers`, `env`, `dir`, `pseudo`) and its `ancestors`/`has` parts; anything left out takes its default.
// Pass the `model` of a `build()` result as it is: a copy, or a model from another install or from the other module format (an `import`
// beside a `require`), is refused, because the values behind it live with the build that made it.
import { readerOf, valueAt as read } from "./core/build/readers.js";
import type { ThemeModel } from "./core/model/types.js";
import * as checksMod from "./core/query/checks.js";
import { checksReport as report, tokenOf } from "./core/query/report.js";
import * as lib from "./core/query/library.js";
import * as q from "./core/query/resolve.js";
import type { PartContext, PartEntry } from "./core/query/resolve.js";

function own(model: ThemeModel): ThemeModel {
  if (model === undefined || model === null) throw new Error("no model: the build failed or was not awaited; read result.messages and pass result.model");
  if (typeof model !== "object" || !("rules" in model) || !("tokens" in model)) throw new Error("not a model: pass result.model, not the build result itself");
  try {
    readerOf(model);
  } catch {
    throw new Error("this model was not made by the build() of this copy of @refractkit/core: pass result.model itself (not a clone), and load ./build and ./query in the same module format (both import or both require) from one install");
  }
  return model;
}

/** A part's entries in cascade order: each `when` (condition), its declarations as expressions, its order and source. */
export const entries = (model: ThemeModel, part: string): PartEntry[] => q.entries(own(model), part);
/** Filter entries by a context and merge them in order: the winning expression and source per property, before values. */
export const mergeEntries = (model: ThemeModel, part: string, list: readonly PartEntry[], context: PartContext) => q.mergeEntries(own(model), part, list, context);
/** A part's winning declarations in a context: typed values with their sources; inherited properties come from the ancestor parts (a part sits in its root). A winner that reads a token carries it as `token: { path, when }`, the shape `checks` uses. */
export const resolve = (model: ThemeModel, part: string, context?: PartContext) => q.resolve(own(model), part, context, tokenOf);
/** Every context a part distinguishes: each combination of what its rules read, one per distinct set of holding rules, times the modes. */
export const contexts = (model: ThemeModel, part: string) => q.contexts(own(model), part);
/** What these queries do not model for a part yet (a used mixin's conditioned entries), so a tool can say so. */
export const uncovered = (model: ThemeModel, part: string) => q.uncovered(own(model), part);
/** Every text/background pairing of every part in every context: WCAG 2 ratio and APCA Lc, with sources. */
export const checks = (model: ThemeModel) => checksMod.checks(own(model));
/** `checks`, and the pairings it could not measure, each with its reason: `{ rows, skipped }`. */
export const checksReport = (model: ThemeModel) => report(own(model));
/** The pairings of one part (all its contexts, or the ones given). */
export const checksOf = (model: ThemeModel, part: string, list?: readonly PartContext[]) => checksMod.checksOf(own(model), part, list);
/** A token for a tool: kind, source, value per mode combination, what it reads and what reads it. */
export const tokenInfo = (model: ThemeModel, path: string) => lib.tokenInfo(own(model), path);
/** The value of a token under a mode combination (other modes at their defaults), and with `width` at that viewport width in px (its `at` entries and what it reads); undefined where it cannot be known. */
export const valueAt = (model: ThemeModel, path: string, modes?: Readonly<Record<string, string | boolean>>, o?: { width?: number }) => read(own(model), path, modes, o?.width);
/** Every token path of the model, in model order. */
export const tokenPaths = (model: ThemeModel): string[] => own(model).tokens.map((t) => t.path);
/** The tokens that read a token directly. */
export const dependents = (model: ThemeModel, path: string) => lib.dependents(own(model), path);
/** Every part of the model (`button.root`), in rule order. */
export const parts = (model: ThemeModel) => lib.parts(own(model));
/** The background layers under a part's text in a context, inner to outer, up to the first opaque one. */
export const backgroundOf = (model: ThemeModel, part: string, context?: PartContext) => lib.backgroundOf(own(model), part, context);

export type { EntryDeclaration, PartContext, PartEntry, PartFacts, Resolved } from "./core/query/resolve.js";
export type { ColourCheck, Skipped, Token } from "./core/query/checks.js";
export type { BackgroundLayer, TokenInfo } from "./core/query/library.js";
export type { Band, Cell, Computed, Condition, Expr, Read, Source, ThemeModel, Varying } from "./core/model/types.js";
export type { ColourValue } from "./core/colour/convert.js";
/**
 * The colour cells that carry a mapping into sRGB (a token whose own value, or a source it reads, was lowered): `[{ path, when, value, sources }]`, with `when` the cell's modes (`{}` at the defaults, `brand` for a brand-mode brand's cell) and `value` its mapped hex. For `check --list`.
 * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
 */
export const mappedTokens = (model: ThemeModel): lib.MappedToken[] => lib.mappedTokens(own(model));
/**
 * A colour of the model as `#rrggbb` (`#rrggbbaa` when translucent), as the CSS adapter spells it. For `check --list`.
 * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
 */
import { formatHex } from "./core/colour/hex.js";
export const colourHex = (colour: import("./core/colour/convert.js").ColourValue): string => formatHex(colour);
/**
 * A token's value under every combination of the modes it varies by (its own tables, what it reads, brand-mode brands; a model the build did not make throws, as `valueAt` does): `[{ modes, computed? }]`, `[{ modes: {} }]` for a token that varies by none. For `check --list`.
 * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
 */
export { tokenCells } from "./core/query/library.js";
/** One token slot of the published table `@refractkit/core/slots.json` (`{ version: 1, slots: SlotRow[] }`): path, kind, unit, strong `hints` and `weak` hints. A type only: the table is data a tool imports itself. */
export type { SlotRow } from "./core/slot-rows.js";
/** The published catalogue `@refractkit/core/catalogue.json` (`{ version: 1, families, properties }`): per CSS property its shorts, keywords, ordered default domains, family and kind, the contract utility and atom names are derived from. Types only: the file is data a tool imports itself. */
export type { CatalogueData, CatalogueDataEntry, CatalogueDataShort } from "./core/catalogue-data.js";
/** The names the grammar reserves for a token or a child in a domain (`base`, `default`, `at`, `unit`, `ref`, `ratio`, `px`…), and the one only a colour's child reserves (`on`): an importer writes them with a trailing `_`. @experimental */
export { AXIS_OUTPUT_NAMES, COLOUR_CHILD_NAMES, RESERVED_TOKEN_NAMES } from "./core/grammar/reserved-names.js";
/** Whether a component, or one of its parts, takes a name the SCSS or styled-components output spells itself (`mode`, `media` with a part `up`, `global-style`): the spellings it would meet, none when the name is free. Core refuses these in every build. @experimental */
export { reservedComponentName } from "./core/model/reserved-component-names.js";
