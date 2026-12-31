// The files 0.1's targets wrote and the files 0.2 writes in their place (step 223b, ADR 0006 decision 3, ADR 0010 decisions 2-5, R-IN-8 "emit -> files"). One `rename` item per 0.1 target, its entries one line per file:
// `variables.css -> <out>/theme.css`. The 0.1 names are the ones the adapters printed (`emit.ts` of 0.1's core: `theme.css`, `styles.css` + `variables.css`, `<subsystem>.css`, `<group>-<variant>.css`; the SCSS adapter's
// `.scss`; styled-components' `theme.ts`, `recipes.ts`, `global.ts`, `media.ts`, `scheme.ts`, `styled.d.ts`; JSON's `theme.json`), so the `names` a scan reads in an import are the same words.
import { isObj } from "./path.js";
import { apiUse, sassNames, themeUse } from "./sass.js";
import type { SassNames } from "./sass.js";
import type { Dict } from "./types.js";

export interface FileMove {
  was: string;
  /** Where it is in 0.2, relative to the instance's folder (`theme.css`, `scss/_theme.scss`). */
  now: string;
  /** A word on what changes with it. */
  note?: string;
}

const base = (p: string): string => p.split(/[\\/]/).pop() ?? p;
const ext = (name: string, to: ".scss"): string => (name.endsWith(to) ? name : `${name.replace(/\.[^./]+$/, "")}${to}`);

/** The `emit` directive of a 0.1 target as its kind and file names (the defaults filled in, as 0.1's `resolveEmitPlan` did). */
export function emitPlan(emit: unknown): { type: "single" | "split" | "subsystem" | "components"; file?: string; variables?: string | false; utilities?: string; base?: string } {
  if (typeof emit === "string") return { type: emit === "split" || emit === "subsystem" || emit === "components" ? emit : "single" };
  if (!isObj(emit)) return { type: "single" };
  const t = emit["type"];
  const type = t === "single" || t === "split" || t === "subsystem" || t === "components" ? t : "variables" in emit ? "split" : "single";
  const s = (k: string): string | undefined => (typeof emit[k] === "string" ? (emit[k] as string) : undefined);
  return { type, ...(s("file") !== undefined && { file: s("file")! }), ...(emit["variables"] === false ? { variables: false as const } : s("variables") !== undefined ? { variables: s("variables")! } : {}), ...(s("utilities") !== undefined && { utilities: s("utilities")! }), ...(s("base") !== undefined && { base: s("base")! }) };
}

/** The target-level flags that add files beside the adapter's own: `preview` (preview.html, css) and `guide` (llms.txt and manifest.json). */
export interface TargetFlags {
  preview?: boolean;
  guide?: boolean;
}

/** What 0.1's target wrote, and where each file is in 0.2. Checked against real 0.1 builds (test/fixtures/0.1-written.json). */
export function fileMoves(use: string, emit: unknown, options: Dict, filesComponents: boolean, target: TargetFlags = {}, sass?: SassNames): FileMove[] {
  const out = adapterMoves(use, emit, options, filesComponents, sass);
  if (target.preview === true && use === "css") out.push({ was: "preview.html", now: "(none)", note: "0.2 writes no preview page" });
  if (target.guide === true) out.push({ was: "llms.txt", now: "(none)", note: "0.2 writes no llms.txt" }, { was: "manifest.json", now: "manifest.json", note: "0.2's manifest is the build's own, in the theme folder, with another shape" });
  return out;
}

function adapterMoves(use: string, emit: unknown, options: Dict, filesComponents: boolean, sass: SassNames = sassNames("df")): FileMove[] {
  const p = emitPlan(emit);
  const out: FileMove[] = [];
  if (use === "css") {
    const one = "0.2 prints one stylesheet with the variables, the rules, the utilities and the globals in the refract.* layers, so the order of loading no longer matters";
    if (p.type === "single") out.push({ was: p.file ?? "theme.css", now: "theme.css" });
    else if (p.type === "split") {
      out.push({ was: p.file ?? "styles.css", now: "theme.css", note: one }, { was: typeof p.variables === "string" ? p.variables : "variables.css", now: "theme.css" });
      if (p.utilities !== undefined) out.push({ was: p.utilities, now: "theme.css" });
      if (p.base !== undefined) out.push({ was: p.base, now: "theme.css" });
    } else if (p.type === "subsystem") out.push({ was: "<subsystem>.css and <subsystem>.variables.css (one pair per subsystem; a filename function names others)", now: "theme.css", note: one });
    else {
      out.push({ was: "<group>-<variant>.css (one file per 0.1 variant; a filename function names others)", now: filesComponents ? "components/<component>.css" : "theme.css", note: "each 0.2 component is one file with every variant of it, named by the component in kebab case" });
      // 0.1's components emit wrote only the components' files: no variables file (checked against a real 0.1 build)
      if (p.utilities !== undefined) out.push({ was: p.utilities, now: "theme.css" });
      if (p.base !== undefined) out.push({ was: p.base, now: "theme.css" });
    }
    return out;
  }
  if (use === "scss") {
    const root = `loaded once from the root stylesheet: ${themeUse(sass.base)}`;
    const api = `the variables and mixins of every other stylesheet: ${apiUse(sass)}`;
    if (p.type === "single") out.push({ was: ext(p.file ?? "theme.scss", ".scss"), now: "scss/_theme.scss", note: `${root}; its variables are in scss/_api.scss, ${apiUse(sass)}` });
    else if (p.type === "split") {
      out.push({ was: ext(p.file ?? "styles.scss", ".scss"), now: "scss/_theme.scss", note: root }, { was: `_${ext(typeof p.variables === "string" ? p.variables : "variables.scss", ".scss")}`, now: "scss/_api.scss", note: api });
      if (p.utilities !== undefined) out.push({ was: ext(p.utilities, ".scss"), now: "scss/_theme.scss" });
      if (p.base !== undefined) out.push({ was: ext(p.base, ".scss"), now: "scss/_theme.scss" });
    } else if (p.type === "components") {
      out.push({ was: "<group>-<variant>.scss (one file per 0.1 variant; a filename function names others)", now: "scss/components/_<component>.scss", note: "one partial per 0.2 component, named in kebab case" });
    } else out.push({ was: "<subsystem>.scss", now: "scss/_theme.scss" });
    return out;
  }
  if (use === "styled-components") {
    const split = p.type === "split";
    const js = options["language"] === "js";
    const e = js ? ".js" : ".ts";
    // 0.2 writes JavaScript with its types unless the config says `js: false`, which migrate writes where 0.1 wrote TypeScript
    const index = `styled/index${e}`;
    out.push({ was: split ? `theme${e}, recipes${e} and global${e}` : p.file === undefined ? `theme${e} (the theme, the css recipes and GlobalStyle)` : base(p.file), now: index, note: "the theme, vars and scope; the generated components and GlobalStyle come from styled/components, which index re-exports; each component's css fragment is <component>Styles" });
    if (!js) out.push({ was: "styled.d.ts", now: "styled/default-theme.ts", note: 'import type {} from the styled module\'s default-theme types props.theme' });
    out.push({ was: `media${e}`, now: index, note: "media.up, media.only, media.down and media.between are exports of the styled module" });
    out.push({ was: `scheme${e}`, now: "(none)", note: "0.2 has no scheme tagged templates: a dark value is the token's, and a rule that differs in dark selects the theme mode's attribute" });
    // the helpers option wrote no color-math file in 0.1 (checked against a real build): it is dropped in the options, not renamed here
    return out;
  }
  if (use === "json") {
    out.push({ was: typeof p.file === "string" ? p.file : "theme.json", now: "theme.json" });
    return out;
  }
  return out;
}

/** The file names (no folder, extension or leading `_`) 0.1's targets wrote: what an import of 0.1's output is called, for the scan. Names a filename function would give are not known. */
export function oldFileNames(targets: readonly { use: string; emit: unknown }[], old: unknown): Set<string> {
  const names = new Set<string>(["theme", "variables", "styles", "rules", "components", "utilities", "base"]);
  for (const t of targets) {
    const p = emitPlan(t.emit);
    for (const f of [p.file, typeof p.variables === "string" ? p.variables : undefined, p.utilities, p.base]) if (f !== undefined) names.add(base(f).replace(/\.[^./]+$/, "").replace(/^_/, ""));
  }
  const comps = isObj(old) && isObj(old["components"]) && isObj(old["components"]["recipes"]) ? (old["components"]["recipes"] as Dict) : {};
  for (const [group, recipes] of Object.entries(comps)) if (isObj(recipes)) for (const variant of Object.keys(recipes)) names.add(`${group}-${variant}`);
  for (const sub of ["colors", "typography", "layout", "effects", "borders", "animation", "globals"]) {
    names.add(sub);
    names.add(`${sub}.variables`);
  }
  return names;
}

/** The names (no folder) of the files 0.1 wrote into a target's folder, as far as they can be known without a build: the app's own files in that folder are not among them. `names` are the stems of the stylesheets and partials 0.1 named. */
export function wroteName(use: string, emit: unknown, options: Dict, target: TargetFlags, names: ReadonlySet<string>): (file: string) => boolean {
  const fixed = new Set<string>([".refract-build.json", "preview.html", "llms.txt", "manifest.json"]);
  for (const m of adapterMoves(use, emit, options, false)) for (const part of m.was.split(/,\s*|\s+and\s+|\s*\(/)) if (/^[\w.-]+\.\w+$/.test(part.trim())) fixed.add(part.trim());
  const ext = use === "scss" ? ".scss" : use === "css" ? ".css" : "";
  const sc = ["theme", "recipes", "global", "media", "scheme", "color-math", "styled.d"];
  return (file) => {
    if (fixed.has(file)) return true;
    if (use === "json") return file === "theme.json";
    if (use === "styled-components") return sc.some((n) => file === `${n}.ts` || file === `${n}.js`);
    if (ext === "" || !file.endsWith(ext)) return false;
    return names.has(file.slice(0, -ext.length).replace(/^_/, ""));
  };
}
