// The partials that print the theme (ADR 0010 decision 4): what `theme.css` and the component files hold, in Sass files. The rules are the shared printer's pieces, one partial per kind and one
// per component, written straight out (not through mixins), so the order and the winners are the CSS adapter's; every value, selector and at-rule goes through the shield, so Sass evaluates none.
import { kebab } from "@refractkit/core/adapter";
import type { AdapterFloor, Core, File, PrintContext, Rule, ThemeModel } from "@refractkit/core/adapter";
import { floorOf, fontsFile, islandBlocks, layerStatement, layerText, printKeyframes, printRulePieces, rulePieces, tokenBlockAndKeyframes } from "@refractkit/css-print";
import type { PrintRewrite, RulePiece } from "@refractkit/css-print";
import { silentBanner } from "./banner.js";
import { sassEmit, shieldValue } from "./emit.js";
import { shieldAtRule, shieldText } from "./shield.js";

/** How a printed rule is written in a Sass file. */
export const rewrite: PrintRewrite = {
  value: (value, d) => shieldValue(d.property, value),
  note: shieldText,
  selector: shieldText,
  atRule: shieldAtRule,
};

/** Files the entry doesn't load, each with the line that does. */
const notLoaded = (what: string, names: readonly string[]): string => (names.length === 0 ? "" : `// ${what}\n${names.map((n) => `//   @use "<this folder>/${n}" as *;\n`).join("")}`);

/** The file a rule would have been printed in. */
function fileOf(rule: Rule, atomic: boolean): string {
  const { kind, path } = rule.owner;
  if (kind === "structural") return "scss/_structures.scss";
  if (kind === "utility") return "scss/_utilities.scss";
  if (kind === "global") return path.startsWith("globals.reset.") ? "scss/_reset.scss" : "scss/_globals.scss";
  return atomic ? "scss/_components.scss" : `scss/components/_${kebab(path.slice("components.".length))}.scss`;
}

const FONTS_NOTE = "// The theme's font faces are a file of their own, as fonts.css is: add `@use \"<this folder>/fonts\";` beside the theme in the app's root stylesheet.\n";

export interface Partials {
  files: File[];
  /** What `_theme.scss` loads, in theme.css's order. */
  entry: string;
  /** Every rule of the theme, split by component: what the part mixins print too. */
  pieces: readonly RulePiece[];
}

export function partials(model: ThemeModel, core: Core, ctx: PrintContext): Partials {
  const silent = silentBanner(ctx.banner);
  const deepest = (model.scopes ?? []).reduce((d, x) => Math.max(d, x.deepest), 1);
  const files: File[] = [];
  const loaded: string[] = [];
  const left: string[] = [];
  /** `loads`: the `@use` of the theme entry, `null` for a file it doesn't load; `as *` for a component, so no component's name can clash with another partial's namespace. */
  const add = (name: string, contents: string, loads: string | null = `@use "${name}";`): void => {
    const slash = name.lastIndexOf("/") + 1;
    files.push({ path: `scss/${name.slice(0, slash)}_${name.slice(slash)}.scss`, contents: `${silent}${contents}` });
    if (loads === null) left.push(name);
    else loaded.push(loads);
  };

  add("layers", `${layerStatement(deepest)}\n`);

  const readable = ctx.options["readable"] === true;
  const tokens = tokenBlockAndKeyframes(model, core, ctx.prefix, ctx.rootSize, { readable, out: sassEmit });
  if (tokens.text !== "") add("root", `@use "layers";\n\n${tokens.text}`);
  if (tokens.keyframes.length > 0) {
    const frames = tokens.keyframes.map((k) => printKeyframes(k, 1, sassEmit));
    add("keyframes", `@use "layers";\n\n${layerText(sassEmit, "refract.tokens", frames)}`);
  }

  // split, as for `files: "components"`: what the printer derives stays within one component, so a component's partial stands alone
  // `atomic`: the shared classes print between the parts' own rules, so one partial holds them all; a part's mixin still writes the part's whole CSS, as composed has it
  const atomic = ctx.strategy === "atomic";
  const quiet = { ...ctx, report: () => {} };
  const rules = rulePieces(model, core, quiet, { deepest, split: !atomic, readable });
  const pieces = atomic ? rulePieces(model, core, { ...quiet, strategy: "composed" }, { deepest, split: true, readable }).pieces : rules.pieces;
  const isAtom = (p: RulePiece): boolean => p.kind === "utility" && p.owner === "atoms";
  const said = new Set<string>();
  for (const { rule, why } of rules.skipped) {
    const problem = `the scss adapter cannot print the rule ${rule.source} (${why}), so it is left out of ${fileOf(rule, atomic)}`;
    if (!said.has(problem)) ctx.report({ code: "scss.no-form", path: rule.source, problem, fix: "it is printed when the state or value reaches what the adapter can write; remove the rule to silence this" });
    said.add(problem);
  }
  const text = (list: readonly RulePiece[]): string => printRulePieces(list, { deepest, rewrite }).text;
  for (const [name, kinds] of [["reset", ["reset"]], ["globals", ["global"]], ["structures", ["container", "structure"]], ["utilities", ["utility"]]] as const) {
    const mine = rules.pieces.filter((p) => (kinds as readonly string[]).includes(p.kind) && !isAtom(p));
    if (mine.length > 0) add(name, `@use "layers";\n\n${text(mine)}`);
  }
  const own = atomic ? rules.pieces.filter((p) => p.part !== undefined || isAtom(p)) : [];
  if (own.length > 0) add("components", `@use "layers";\n\n${text(own)}`);
  for (const component of atomic ? [] : rules.components) {
    const mine = rules.pieces.filter((p) => p.part?.component === component);
    const name = `components/${kebab(component)}`;
    // a component with no rule still has its file, so loading it never fails (as the css adapter's, Q955)
    // under `files: "components"` the entry doesn't load it, as theme.css leaves the component rules out
    add(name, `@use "../layers";\n${mine.length === 0 ? "" : `\n${text(mine)}`}`, ctx.options["files"] === "components" ? null : `@use "${name}" as *;`);
  }

  // an island's partial is loaded by the page that uses it, not by the entry
  const islands = islandBlocks(model, core, ctx.prefix, ctx.rootSize, { readable, out: sassEmit, pruned: tokens.pruned });
  for (const { name, file } of islands) {
    const path = `scss/scopes/_${kebab(name)}.scss`;
    for (const { entry, why } of file.notYet)
      ctx.report({ code: "scss.no-form", path: entry.source, problem: `the scss adapter cannot print the ${entry.kind} token ${entry.path} (${why}), so it is left out of ${path}`, fix: "give it a value the adapter can write, or remove the token to silence this" });
    files.push({ path, contents: `${silent}@use "../layers";\n\n${file.text}` });
  }

  const fonts = fontsFile(model, false, sassEmit);
  if (fonts !== undefined) files.push({ path: "scss/_fonts.scss", contents: `${silent}${fonts}` });
  return { files, pieces, entry: `${fonts === undefined ? "" : FONTS_NOTE}${notLoaded("The components are files of their own (files: \"components\"): add the line of each one the app uses, after the theme.", left)}${notLoaded("A brand island is a file of its own: add its line to the stylesheet of the pages that use it.", islands.map((x) => `scopes/${kebab(x.name)}`))}${loaded.join("\n")}\n` };
}

/** The partials that reach the compiled CSS. */
const PRINTED = /^scss\/(?:_(?:root|keyframes|reset|globals|structures|components|utilities|fonts)|(?:components|scopes)\/_[^/]+)\.scss$/;

/** The floor of the CSS the partials compile to, from the CSS adapter's table: each shielded string is read back as the CSS it holds (the table looks past strings). */
export function scssFloor(files: Readonly<Record<string, string | Uint8Array>>): AdapterFloor | undefined {
  const sheets = Object.entries(files).flatMap(([path, contents]) =>
    PRINTED.test(path) && typeof contents === "string"
      ? [[`${path}.css`, contents.replace(/^\/\/.*$/gm, "").replace(/#\{"((?:[^"\\\n]|\\.)*)"\}/g, (_, inner: string) => inner.replace(/\\(.)/g, "$1"))] as const]
      : [],
  );
  return floorOf(Object.fromEntries(sheets));
}
