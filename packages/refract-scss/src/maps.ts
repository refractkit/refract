// `scss/_maps.scss` (ADR 0010 decision 4): the theme's registry as maps an app can loop over and the mixins check names against. No query, selector, attribute or name is spelled here: each one is what the
// shared CSS printer (or a naming helper of core's) writes for the same condition, so it is the one `theme.css` holds.
import { containerAnchorName } from "@refractkit/core/adapter";
import type { Condition, Core, Rule, ThemeModel, ValueEntry } from "@refractkit/core/adapter";
import { appModes, appStates, bindingSelector, containerDeclaration, keyframesRef, nameFormOf, printPartRule, seedUnitOf, typographyPresets } from "@refractkit/css-print";
import type { Names, PrintedSelector } from "@refractkit/css-print";
import { cssText, quoted, sassValue } from "./sass.js";
import type { Node } from "./sass.js";

/** A rule made up to ask the printer how it writes one condition; `.x` stands for the part's class. */
const probe = (condition: Condition, more: Partial<Rule> = {}): Rule => ({ owner: { kind: "part", path: "components.x" }, part: "root", condition, declarations: [], source: "scss", ...more }) as unknown as Rule;

const printed = (model: ThemeModel, prefix: string, condition: Condition, more?: Partial<Rule>): PrintedSelector[] => printPartRule(probe(condition, more), model.context, prefix) ?? [];

/** The query of a width or container condition: its at-rule without the at-word; "" when the condition holds everywhere. */
const queryOf = (model: ThemeModel, prefix: string, condition: Condition): string => printed(model, prefix, condition)[0]?.wrappers[0] ?? "";

/** What a printed text holds where `at` says; a printer that writes it another way is an error that names the place, not a wrong map. */
function cut(text: string | undefined, at: RegExp): string {
  const found = text === undefined ? undefined : at.exec(text)?.[1];
  if (found === undefined) throw new Error(`scss/_maps.scss: ${JSON.stringify(text)} is not printed as ${at.source}`);
  return found;
}

/** The width in `(width < 640px)`. */
const widthIn = (query: string): string => cut(query, /< (\S+)\)$/);

function breakpointMaps(model: ThemeModel, prefix: string): { breakpoints: Node; queries: Node } {
  const names = [...model.context.breakpoints].sort((a, b) => a.px - b.px).map((b) => b.name);
  const media = (condition: Condition): string => queryOf(model, prefix, condition).replace(/^@media /, "");
  const widths = new Map(names.map((n) => [n, widthIn(media({ at: { max: n } }))]));
  // a width of 0 holds everywhere, so the sheet has no query for it: the manifest's own form, which a loop can print
  const edge = (at: (name: string) => Condition["at"]): Node => new Map(names.map((n) => [n, quoted(media({ at: at(n)! }) || `(width >= ${widths.get(n)!})`)]));
  return {
    breakpoints: widths,
    queries: new Map([["up", edge((n) => ({ min: n }))], ["down", edge((n) => ({ max: n }))], ["only", edge((n) => ({ only: n }))]]),
  };
}

function containerMap(model: ThemeModel, prefix: string): Node {
  const { containers, containerOrder } = model.context;
  const ordered = containerOrder === undefined ? containers : containerOrder.flatMap((n) => containers.filter((c) => c.name === n));
  return new Map(
    ordered.map((c) => {
      const width = (size: string): string => widthIn(queryOf(model, prefix, { container: { [c.name]: { max: size } } } as Condition));
      return [
        c.name,
        new Map<string, Node>([
          ["name", quoted(cut(containerDeclaration(c, prefix), /^container: (\S+) \//))],
          ["anchor", quoted(containerAnchorName(c.name, { prefix }))],
          ["type", quoted(c.type)],
          ["sizes", new Map(Object.keys(c.sizes).map((s): [string, string] => [s, width(s)]))],
        ]),
      ];
    }),
  );
}

/** The theme's modes. `selectors` is each value's block selector, for an on/off mode too (`"true"`, `"false"`); `media` and `unset` are a bound value's query and the selector its media block starts from. */
function modeMap(model: ThemeModel, core: Core, prefix: string): Node {
  return new Map(
    appModes(model, core, prefix).map(({ name, attribute, default: initial, values }) => {
      const bound = values.filter((v) => v.media !== undefined);
      const entry = new Map<string, Node>([
        ["attribute", quoted(attribute)],
        ["default", quoted(initial)],
        ["values", values.map((v) => quoted(v.key))],
        ["selectors", new Map(values.map((v) => [v.key, quoted(v.selector)]))],
      ]);
      if (bound.length > 0) {
        entry.set("media", new Map(bound.map((v) => [v.key, quoted(v.media!)])));
        entry.set("unset", quoted(bindingSelector(core, prefix, name)!));
      }
      return [name, entry];
    }),
  );
}

/** Every state the theme may use: a list of one entry, or of two for an alias of hover and other members. */
const stateMap = (model: ThemeModel, core: Core, prefix: string): Node =>
  new Map(appStates(model, core, prefix).map(({ name, halves }) => [name, halves.map((h) => new Map([["selector", quoted(h.selector)], ["media", h.media === null ? "null" : quoted(h.media)]]))]));

function keyframesMap(entries: readonly ValueEntry[], n: Names, core: Core): Node {
  return new Map(
    entries.map((e) => [core.keyframesName(e.path.split(".").slice(2).join("-"), { prefix: "" }), quoted(keyframesRef({ kind: "ref", path: e.path } as never, n)!)]),
  );
}

const typographyMap = (model: ThemeModel, core: Core, n: Names): Node => new Map([...typographyPresets(model, core, n)].map(([name, lines]) => [name, new Map([...lines].map(([k, v]) => [k, cssText(v)]))]));

/** What stands over each map in the file, and in an editor's hover. */
const ABOUT: Readonly<Record<string, readonly string[]>> = {
  breakpoints: ["Breakpoint -> its width: `@each $name, $width in $breakpoints`."],
  queries: ['"up", "down" and "only" -> breakpoint -> its media query: `@media #{map.get($queries, "up", "md")}`. The media-up(), media-down() and media-only() mixins print these.'],
  containers: ["Container -> its printed name, the class of its anchor, its type, and its sizes (size -> width)."],
  modes: [
    "Mode -> the attribute that sets it, its default, its values, and the selector of an element that sets each value.",
    '"media" (for a mode bound to a media query): value -> the query it follows where nothing sets the mode, and "unset": the root when it sets nothing.',
  ],
  states: ['State -> a list of one or two entries, each a "selector" to add to a rule (`&#{…}`) and the "media" query it goes in, or null. The state() mixin prints them.'],
  keyframes: ["Keyframes -> the name its @keyframes block is printed under."],
  typography: ["Typography preset -> its declarations (property -> value), without those it has under a state, a mode or a width."],
};

/** `notPrinted`: the paths of the tokens the token printer could not print. */
export function mapsFile(model: ThemeModel, core: Core, prefix: string, rootSize: number, notPrinted: ReadonlySet<string>): string {
  const values = core.values(model);
  const n: Names = { core, prefix, rootSize, seedUnit: (p) => seedUnitOf(model, core, p), nameForm: nameFormOf(values) };
  const { breakpoints, queries } = breakpointMaps(model, prefix);
  const maps: [string, Node][] = Object.entries({
    breakpoints: breakpoints,
    queries: queries,
    containers: containerMap(model, prefix),
    modes: modeMap(model, core, prefix),
    states: stateMap(model, core, prefix),
    keyframes: keyframesMap(values.filter((e) => e.kind === "keyframes" && !notPrinted.has(e.path)), n, core),
    typography: typographyMap(model, core, n),
  });
  return [
    "// The theme's registry, to loop over. Every query, selector, attribute and name is the one the CSS output prints; keys are quoted strings, as the theme writes them (states and keyframes: as they are printed, `focus-visible`).",
    "",
    ...maps.flatMap(([name, node]) => [...ABOUT[name]!.map((l) => `/// ${l}`), `$${name}: ${sassValue(node)};`, ""]),
  ].join("\n");
}
