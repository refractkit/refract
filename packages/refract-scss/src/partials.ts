// The partials that print the theme (ADR 0010 decision 4): what `theme.css` and the component files hold, in Sass files. The rules are the shared printer's pieces, one partial per kind and one
// per component, written straight out (not through mixins), so the order and the winners are the CSS adapter's; every value, selector and at-rule goes through the shield, so Sass evaluates none.
import { kebab } from "@refractkit/core/adapter";
import type { AdapterFloor, Core, File, PrintContext, Rule, ThemeModel } from "@refractkit/core/adapter";
import { emitFor, floorOf, fontsFile, layerStatement, layerText, printKeyframes, printRulePieces, rulePieces, tokenBlockAndKeyframes } from "@refractkit/css-print";
import type { PrintRewrite, RulePiece } from "@refractkit/css-print";
import { silentBanner } from "./banner.js";
import { shield, shieldAtRule, shieldText } from "./shield.js";
import { shieldSheet } from "./sheet.js";

/** A declaration's value as a Sass file holds it. */
const declared = (value: string, declaration: { property: string }): string => (declaration.property.startsWith("--") ? shieldText(value) : shield(value));
const rewrite: PrintRewrite = {
  value: declared,
  note: shieldText,
  selector: shieldText,
  atRule: shieldAtRule,
};

/** The file a rule would have been printed in. */
function fileOf(rule: Rule): string {
  const { kind, path } = rule.owner;
  if (kind === "structural") return "scss/_structures.scss";
  if (kind === "utility") return "scss/_utilities.scss";
  if (kind === "global") return path.startsWith("globals.reset.") ? "scss/_reset.scss" : "scss/_globals.scss";
  return `scss/components/_${kebab(path.slice("components.".length))}.scss`;
}

const FONTS_NOTE = "// The theme's font faces are a file of their own, as fonts.css is: add `@use \"<this folder>/fonts\";` beside the theme in the app's root stylesheet.\n";

export interface Partials {
  files: File[];
  /** What `_theme.scss` loads, in theme.css's order. */
  entry: string;
}

export function partials(model: ThemeModel, core: Core, ctx: PrintContext): Partials {
  const silent = silentBanner(ctx.banner);
  const deepest = (model.scopes ?? []).reduce((d, x) => Math.max(d, x.deepest), 1);
  const files: File[] = [];
  const loaded: string[] = [];
  /** `loads`: the `@use` of the theme entry; `as *` for a component, so no component's name can clash with another partial's namespace. */
  const add = (name: string, contents: string, loads = `@use "${name}";`): void => {
    const slash = name.lastIndexOf("/") + 1;
    files.push({ path: `scss/${name.slice(0, slash)}_${name.slice(slash)}.scss`, contents: `${silent}${contents}` });
    loaded.push(loads);
  };

  add("layers", `${layerStatement(deepest)}\n`);

  const tokens = tokenBlockAndKeyframes(model, core, ctx.prefix, ctx.rootSize);
  if (tokens.text !== "") add("root", `@use "layers";\n\n${shieldSheet(tokens.text)}`);
  if (tokens.keyframes.length > 0) {
    const out = emitFor(false);
    const frames = tokens.keyframes.map((k) => printKeyframes(k, 1, out, rewrite));
    add("keyframes", `@use "layers";\n\n${layerText(out, "refract.tokens", frames)}`);
  }

  // split, as for `files: "components"`: what the printer derives stays within one component, so a component's partial stands alone
  const rules = rulePieces(model, core, { ...ctx, report: () => {} }, { deepest, split: true });
  const said = new Set<string>();
  for (const { rule, why } of rules.skipped) {
    const problem = `the scss adapter cannot print the rule ${rule.source} (${why}), so it is left out of ${fileOf(rule)}`;
    if (!said.has(problem)) ctx.report({ code: "scss.no-form", path: rule.source, problem, fix: "it is printed when the state or value reaches what the adapter can write; remove the rule to silence this" });
    said.add(problem);
  }
  const text = (list: readonly RulePiece[]): string => printRulePieces(list, { deepest, rewrite }).text;
  for (const [name, kinds] of [["reset", ["reset"]], ["globals", ["global"]], ["structures", ["container", "structure"]], ["utilities", ["utility"]]] as const) {
    const mine = rules.pieces.filter((p) => (kinds as readonly string[]).includes(p.kind));
    if (mine.length > 0) add(name, `@use "layers";\n\n${text(mine)}`);
  }
  for (const component of rules.components) {
    const mine = rules.pieces.filter((p) => p.part?.component === component);
    const name = `components/${kebab(component)}`;
    // a component with no rule still has its file, so loading it never fails (as the css adapter's, Q955)
    add(name, `@use "../layers";\n${mine.length === 0 ? "" : `\n${text(mine)}`}`, `@use "${name}" as *;`);
  }

  const fonts = fontsFile(model, false);
  if (fonts !== undefined) files.push({ path: "scss/_fonts.scss", contents: `${silent}${shieldSheet(fonts)}` });
  return { files, entry: `${fonts === undefined ? "" : FONTS_NOTE}${loaded.join("\n")}\n` };
}

/** The partials that reach the compiled CSS. */
const PRINTED = /^scss\/(?:_(?:root|keyframes|reset|globals|structures|utilities|fonts)|components\/_[^/]+)\.scss$/;

/** The floor of the CSS the partials compile to, from the CSS adapter's table: each shielded string is read back as the CSS it holds (the table looks past strings). */
export function scssFloor(files: Readonly<Record<string, string | Uint8Array>>): AdapterFloor | undefined {
  const sheets = Object.entries(files).flatMap(([path, contents]) =>
    PRINTED.test(path) && typeof contents === "string"
      ? [[`${path}.css`, contents.replace(/^\/\/.*$/gm, "").replace(/#\{"((?:[^"\\\n]|\\.)*)"\}/g, (_, inner: string) => inner.replace(/\\(.)/g, "$1"))] as const]
      : [],
  );
  return floorOf(Object.fromEntries(sheets));
}
