// wire-styled: the styled-components half of `refract init`'s app wiring (ADR 0010 decision 3; step 205). `planStyled` adds its edits to a plan of wire.ts / wire-more.ts, under their rules: reads only, a second run finds
// everything present, what can't be edited safely is printed, an edit that does not parse is not written. The files are read as text with a small JSX reader of its own, so a JavaScript app with no TypeScript is wired too.
//
// Rules decided here:
//  - An app that built before `init` builds after it: without React, or with a styled-components below 6.4.0 (the printed modules stop on load there), nothing imports the styled modules; the reason is printed.
//  - The theme's global styles load once. With the css adapter (or a Sass `@use` line) in play the stylesheet holds them, so `<GlobalStyle />` is not rendered and one line says so; else it is rendered.
//  - The import is `@refract-theme/styled` when the alias is read by the bundler and the type check, else the relative path to `<out>/styled`. An app with a `GlobalStyle` of its own gets the theme's as `ThemeGlobalStyle`.
//    A file of the app's that renders the theme's `GlobalStyle` already is left as it is.
//  - Vite: in the file that calls `createRoot(…).render(…)` or `hydrateRoot(…)`, a sibling before the app: the first child of `StrictMode` or a fragment, else both in a new fragment (never inside another component,
//    which may want a single child).
//  - Next, app router: `app/refract-registry` (the style registry, with `GlobalStyle`) around everything in the root layout's `<body>`, which imports nothing from the styled modules (under webpack a layout that does puts every
//    component on every page). An app with a registry keeps it: `GlobalStyle` goes into a client file of its own, `app/refract-global-style`, rendered inside the registry, where the layout shows that it is inside.
//  - Next, pages router: `GlobalStyle` in `_app` (written when there is none), a missing `_document` with `ServerStyleSheet` written; an existing one with no `getInitialProps` gets one added, another shape is left and the lines are a warning.
//  - Next: `compiler.styledComponents` in next.config (without it a dev server logs a hydration mismatch after an edit).
//  - `styled/fonts.css` (a theme with font faces) is imported once when the css adapter does not do it.
import { existsSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { firstFile, insertFirstImport, insertMember, entries, eolOf, indentUnit, isThemeFile, parses, read, scriptStyle, themeRef } from "./wire.js";
import type { Box, ThemeAt, Ts, WireInput, WireItem, WirePlan } from "./wire.js";
import { NEXT_CONFIG_FILES } from "./wire-more.js";
import { loadTypescriptFrom } from "./fix.js";

const posix = (p: string): string => p.split(sep).join("/");
/** The floor of the printed modules (the adapter's peer range). */
export const STYLED_RANGE = "^6.4.0";
const DOCS = "https://styled-components.com/docs/advanced#nextjs";

export interface StyledDecision {
  /** Is `@refract-theme` read by the bundler and the type check? */
  alias: boolean;
  /** What loads the theme's global styles instead of `GlobalStyle`; undefined: `GlobalStyle` does. */
  loadedBy?: "css" | "sass";
}

// ---- versions ----
const depsOf = (pkg: Record<string, unknown>, keys: readonly string[]): Record<string, string> => Object.assign({}, ...keys.map((k) => (typeof pkg[k] === "object" && pkg[k] !== null ? pkg[k] : {}))) as Record<string, string>;
const installed = (cwd: string, name: string): string | undefined => {
  for (let d = cwd; ; d = dirname(d)) {
    try {
      const v = (JSON.parse(read(d, `node_modules/${name}/package.json`) ?? "") as { version?: unknown }).version;
      if (typeof v === "string") return v;
    } catch {
      /* not here */
    }
    if (dirname(d) === d) return undefined;
  }
};
const atLeast = (version: string, major: number, minor: number): boolean => {
  const [a = 0, b] = version.split(".").map((n) => (/^\d+$/.test(n) ? Number(n) : undefined));
  return a > major || (a === major && (b === undefined || b >= minor));
};
/** Can a declared range hold 6.4.0 or later? What is not a version range (a tag, a path, a protocol) counts as able. */
const reachesStyled = (declared: string): boolean =>
  declared.split("||").some((part) => {
    const range = part.trim().replace(/^npm:.*@/, "");
    if (/^[a-z]+:/i.test(range)) return true;
    const first = /(<=|<|>=|>|\^|~|=)?\s*v?(\d+(?:\.(?:\d+|x|\*))*)/.exec(range);
    if (first === null) return true;
    const [, op = "", version] = first as unknown as [string, string | undefined, string];
    if (op.startsWith(">")) return true;
    if (op.startsWith("<")) return atLeast(version, 6, 5);
    const [major = "0", minor] = version.split(".");
    // `^6.0`, `6`, `6.x`: any 6.x from there on
    if (op === "^" || minor === undefined || minor === "x" || minor === "*") return Number(major) >= 6;
    return atLeast(version, 6, 4);
  });

/** Why this app gets no styled-components wiring at all, or undefined. */
export function styledBlocked(cwd: string, pkg: Record<string, unknown>): string | undefined {
  const all = depsOf(pkg, ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]);
  if (all["react"] === undefined) return "React is not a dependency of this package, and the styled-components output is React components: install react and react-dom (18 or later), then run `refract init` again";
  const react = installed(cwd, "react");
  if (react !== undefined && !atLeast(react, 18, 0)) return `the installed React ${react} is older than the styled-components output needs (18): upgrade it, then run \`refract init\` again`;
  const declared = all["styled-components"];
  if (declared === undefined) return undefined;
  const found = installed(cwd, "styled-components");
  const old = found !== undefined && !atLeast(found, 6, 4) ? `the installed styled-components ${found}` : !reachesStyled(declared) ? `styled-components ${JSON.stringify(declared)}` : undefined;
  return old === undefined ? undefined : `${old} is older than the printed modules need (6.4.0): set styled-components to ${JSON.stringify(STYLED_RANGE)}, install it, then run \`refract init\` again (init changes no dependency of yours)`;
}

// ---- a small reader of JSX ----
/** The text with its comments blanked (same length, same line breaks). Strings are read over, so `//` in one stays. */
function mask(t: string): string {
  return t.replace(/\/\*[\s\S]*?\*\/|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|(?<![:\\])\/\/[^\n]*/g, (m, str: string | undefined) => (str !== undefined ? m : m.replace(/[^\n]/g, " ")));
}
/** `mask`, with what is inside a string blanked too: a tag or a call written in a string is not one. For searching only. */
function blank(t: string): string {
  return mask(t).replace(/("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)/g, (s) => `${s[0]!}${s.slice(1, -1).replace(/[^\n]/g, " ")}${s[0]!}`);
}
/** The next index past whitespace and comments. */
function skip(t: string, i: number): number {
  return i + /^(?:\s|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*/.exec(t.slice(i))![0].length;
}
/** The index after the closing quote of the string at `i`, or -1. */
function skipString(t: string, i: number): number {
  const q = t[i];
  for (let j = i + 1; j < t.length; j++) {
    if (t[j] === "\\") j++;
    else if (t[j] === q) return j + 1;
    else if (t[j] === "\n" && q !== "`") return -1;
  }
  return -1;
}
/** The index after the bracket that closes the one at `i`, or -1. JSX inside is read as JSX (its text may hold quotes and brackets). */
function skipBracket(t: string, i: number): number {
  let depth = 0;
  for (let j = i; j < t.length; j++) {
    const c = t[j]!;
    if (c === "/" && (t[j + 1] === "/" || t[j + 1] === "*")) j = skip(t, j) - 1;
    else if (c === '"' || c === "'" || c === "`") {
      j = skipString(t, j) - 1;
      if (j < 0) return -1;
    } else if (c === "<" && /[A-Za-z>]/.test(t[j + 1] ?? "") && /(?:[{(&|?:=>,[]|\breturn)\s*$/.test(t.slice(Math.max(0, j - 12), j))) {
      const el = jsx(t, j);
      if (el !== undefined) j = el.end - 1;
    } else if (c === "{" || c === "(" || c === "[") depth++;
    else if (c === "}" || c === ")" || c === "]") {
      if (--depth === 0) return j + 1;
    }
  }
  return -1;
}
interface Jsx {
  name: string;
  start: number;
  /** After the `>` of the opening tag. */
  openEnd: number;
  end: number;
  elements: Jsx[];
  /** The `{…}` children. */
  exprs: { start: number; end: number }[];
}
/** The JSX element (or fragment) that starts at `i`; undefined when what is there is not one. */
function jsx(t: string, i: number): Jsx | undefined {
  const head = /^<([A-Za-z_$][\w$.:-]*)?/.exec(t.slice(i, i + 200));
  if (head === null) return undefined;
  const name = head[1] ?? "";
  let j = i + head[0].length;
  const out: Jsx = { name, start: i, openEnd: 0, end: 0, elements: [], exprs: [] };
  for (;;) {
    j = skip(t, j);
    const c = t[j];
    if (c === ">") break;
    if (c === "/" && t[j + 1] === ">") return { ...out, openEnd: j + 2, end: j + 2 };
    if (c === "{") j = skipBracket(t, j);
    else if (c === '"' || c === "'") j = skipString(t, j);
    else if (c === "<") j = jsx(t, j)?.end ?? -1;
    else {
      const word = /^(?:[A-Za-z_$][\w$:-]*|=)/.exec(t.slice(j, j + 200));
      if (word === null) return undefined;
      j += word[0].length;
    }
    if (j < 0) return undefined;
  }
  out.openEnd = ++j;
  while (j < t.length) {
    if (t[j] === "{") {
      const end = skipBracket(t, j);
      if (end < 0) return undefined;
      out.exprs.push({ start: j, end });
      j = end;
    } else if (t[j] === "<" && t[j + 1] === "/") {
      const close = /^<\/\s*([A-Za-z_$][\w$.:-]*)?\s*>/.exec(t.slice(j, j + 200));
      return close !== null && (close[1] ?? "") === name ? { ...out, end: j + close[0].length } : undefined;
    } else if (t[j] === "<") {
      const child = jsx(t, j);
      if (child === undefined) return undefined;
      out.elements.push(child);
      j = child.end;
    } else j++;
  }
  return undefined;
}
const walk = (el: Jsx, visit: (el: Jsx, ancestors: readonly Jsx[]) => void, above: readonly Jsx[] = []): void => {
  visit(el, above);
  for (const c of el.elements) walk(c, visit, [...above, el]);
};

// ---- imports ----
const IMPORT = /^[ \t]*import\b(?:[^;"']|\n)*?["']([^"'\n]+)["'][ \t]*;?/gm;
const imports = (text: string): { statement: string; spec: string; end: number }[] => [...mask(text).matchAll(IMPORT)].map((m) => ({ statement: m[0], spec: m[1]!, end: m.index + m[0].length }));
/** After the last import, or where a first one goes. */
function addImport(text: string, line: string): string {
  const all = imports(text);
  if (all.length === 0) return insertFirstImport(text, line);
  const at = all[all.length - 1]!.end;
  const nl = text.indexOf("\n", at);
  const end = nl === -1 ? text.length : text[nl - 1] === "\r" ? nl - 1 : nl;
  const lineEnd = /^[ \t]*(\/\/.*)?$/.test(text.slice(at, end)) ? end : at;
  return `${text.slice(0, lineEnd)}${eolOf(text)}${line}${text.slice(lineEnd)}`;
}

/** The theme's styled modules as one app names them. */
interface Theme {
  cwd: string;
  out: string;
  name?: string;
  alias: boolean;
}
const at = (th: Theme, file: string): ThemeAt => ({ from: file, out: th.out, ...(th.name !== undefined && { name: th.name }) });
/** The specifier `file` writes for `refract/<leaf>`. */
function spec(th: Theme, file: string, leaf: string): string {
  if (th.alias) return `@refract-theme/${leaf}`;
  const r = posix(relative(dirname(file), `${th.out}/${leaf}`));
  return r.startsWith(".") ? r : `./${r}`;
}
const isStyled = (th: Theme, file: string, s: string): boolean => isThemeFile(s.replace(/\/index(?:\.\w+)?$/, ""), at(th, file), "styled");
/** Does this file render the theme's `GlobalStyle`? */
function rendersGlobal(th: Theme, file: string, text: string): boolean {
  const bare = blank(text);
  return imports(text).some((i) => {
    if (!isStyled(th, file, i.spec)) return false;
    const ns = /\*\s*as\s+([A-Za-z_$][\w$]*)/.exec(i.statement)?.[1];
    const named = /\{[^}]*\bGlobalStyle\b(?:\s+as\s+([A-Za-z_$][\w$]*))?[^}]*\}/.exec(i.statement);
    const local = ns !== undefined ? `${ns}\\.GlobalStyle` : named !== null ? (named[1] ?? "GlobalStyle") : undefined;
    return local !== undefined && new RegExp(`<${local}(?![\\w$.])`).test(bare);
  });
}
/** The import of `GlobalStyle` for a file, under another name when the file uses that one already. */
function globalImport(th: Theme, file: string, text: string): { local: string; line: string } {
  const st = scriptStyle(text);
  const local = /\bGlobalStyle\b/.test(blank(text)) ? "ThemeGlobalStyle" : "GlobalStyle";
  return { local, line: `import { GlobalStyle${local === "GlobalStyle" ? "" : ` as ${local}`} } from ${st.str(spec(th, file, "styled"))}${st.semi}` };
}

/** The app's source files (not the output, not `node_modules`, not a dot-folder). */
function sources(cwd: string, out: string): string[] {
  const found: string[] = [];
  const visit = (rel: string, depth: number): void => {
    let list;
    try {
      list = readdirSync(join(cwd, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of list.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const path = `${rel}/${e.name}`;
      if (e.name.startsWith(".") || e.name === "node_modules" || path === out || found.length >= 3000) continue;
      if (e.isDirectory()) {
        if (depth < 8) visit(path, depth + 1);
      } else if (/\.[cm]?[jt]sx?$/.test(e.name) && !e.name.endsWith(".d.ts")) found.push(path);
    }
  };
  for (const d of ["app", "src", "pages", "components", "lib"]) visit(d, 0);
  return found;
}

// ---- putting `<GlobalStyle />` beside a tree ----
const WRAPPERS = /^(?:(?:React\.)?(?:StrictMode|Fragment))?$/;
const indentAt = (t: string, pos: number): string => /^[ \t]*/.exec(t.slice(t.lastIndexOf("\n", pos - 1) + 1))![0];
/** `<local />` as a sibling before the app: the first child of `StrictMode` or a fragment, else both in a new fragment around `el`. */
function beside(text: string, el: Jsx, local: string): string {
  const eol = eolOf(text);
  const unit = indentUnit(text);
  const tag = `<${local} />`;
  if (WRAPPERS.test(el.name) && el.openEnd !== el.end) {
    const first = skip(text, el.openEnd);
    const child = text.slice(el.openEnd, first).includes("\n") ? `${eol}${indentAt(text, first)}${tag}` : tag;
    return `${text.slice(0, el.openEnd)}${child}${text.slice(el.openEnd)}`;
  }
  const tree = text.slice(el.start, el.end);
  const indent = indentAt(text, el.start);
  const before = text.slice(text.lastIndexOf("\n", el.start - 1) + 1, el.start);
  if (!tree.includes("\n")) return `${text.slice(0, el.start)}<>${tag}${tree}</>${text.slice(el.end)}`;
  const shifted = tree.split("\n").join(`\n${unit}`);
  const wrapped = `<>${eol}${indent}${unit}${tag}${eol}${indent}${unit}${shifted}${eol}${indent}</>`;
  // an element that starts in the middle of a line (`return (<A>`) keeps its place
  return `${text.slice(0, el.start)}${before.trim() === "" ? wrapped : `<>${tag}${tree}</>`}${text.slice(el.end)}`;
}

/** The tree a Vite entry renders: the one `render` or `hydrateRoot` call of `react-dom/client`, with JSX written in it. */
function rootTree(text: string): Jsx | string {
  const bare = blank(text);
  if (!/from\s*["']react-dom\/client["']/.test(mask(text))) return "no `createRoot` or `hydrateRoot` of react-dom/client in it";
  const calls = [...bare.matchAll(/\.render\s*\(|(?<![\w$])hydrateRoot\s*\(/g)];
  if (calls.length !== 1) return calls.length === 0 ? "no `render` call in it" : "more than one `render` call";
  const call = calls[0]!;
  let i = skip(text, call.index + call[0].length);
  if (call[0].includes("hydrateRoot")) {
    // past the container argument
    while (i < text.length && text[i] !== ",") {
      if ("([{".includes(text[i]!)) i = skipBracket(text, i);
      else if (`"'\``.includes(text[i]!)) i = skipString(text, i);
      else if (text[i] === ")") break;
      else i++;
      if (i < 0) break;
    }
    if (i < 0 || text[i] !== ",") return "the tree it hydrates is not written in the call";
    i = skip(text, i + 1);
  }
  while (text[i] === "(") i = skip(text, i + 1);
  const el = text[i] === "<" ? jsx(text, i) : undefined;
  if (el === undefined || !/[),]/.test(text[skip(text, el.end)] ?? "")) return "the tree it renders is not written as JSX in the call";
  return el;
}

interface Ctx {
  i: WireInput;
  ts: Ts | undefined;
  th: Theme;
  cur: (rel: string) => string | undefined;
  files: Map<string, string>;
  items: WireItem[];
}
const edit = (c: Ctx, path: string, text: string, what: string, lines: string[], created = false): void => {
  c.files.set(path, text);
  c.items.push({ kind: "edit", path, what, lines, ...(created && { created: true }) });
};
const todo = (c: Ctx, what: string): void => void c.items.push({ kind: "not-yet", what });
const keep = (c: Ctx, path: string, reason: string): void => void c.items.push({ kind: "keep", path, reason });

/** The lines to paste where `GlobalStyle` can't be placed. */
const manualGlobal = (c: Ctx, file: string, why: string): void => {
  const local = /\bGlobalStyle\b/.test(blank(c.cur(file) ?? "")) ? "ThemeGlobalStyle" : "GlobalStyle";
  todo(c, `${file}: add \`import { GlobalStyle${local === "GlobalStyle" ? "" : ` as ${local}`} } from "${spec(c.th, file, "styled")}";\` and render \`<${local} />\` once, at the app's root, beside your app (${why})`);
};

/** The file of the app that renders the theme's `GlobalStyle` already, other than `except`. */
const renderedIn = (c: Ctx, except?: string): string | undefined =>
  sources(c.i.cwd, c.th.out).find((f) => {
    const text = f === except ? undefined : c.cur(f);
    return text !== undefined && text.includes("GlobalStyle") && rendersGlobal(c.th, f, text);
  });

function wireViteRoot(c: Ctx): void {
  const names = entries("vite", undefined)!;
  const mounts = (f: string): boolean => /\bcreateRoot\b|\bhydrateRoot\b|\.render\s*\(/.test(blank(c.cur(f) ?? ""));
  const file = names.find((f) => existsSync(join(c.i.cwd, f)) && mounts(f)) ?? firstFile(c.i.cwd, names);
  const present = renderedIn(c);
  if (present !== undefined) return keep(c, present, "<GlobalStyle /> present");
  if (file === undefined) return manualGlobal(c, "your entry", "no src/main.tsx, .ts, .jsx or .js was found");
  const text = c.cur(file)!;
  const tree = rootTree(text);
  if (typeof tree === "string") return manualGlobal(c, file, tree);
  const { local, line } = globalImport(c.th, file, text);
  const next = addImport(beside(text, tree, local), line);
  if (!parses(c.ts, file, next)) return manualGlobal(c, file, "the edit would not parse, so nothing was changed");
  edit(c, file, next, "<GlobalStyle />, the theme's global styles, once at the root", [line, `<${local} />`]);
}

// ---- Next: app router ----
const clientFile = (lines: string[]): string => `"use client";\n\n${lines.join("\n")}\n`;
function registryText(th: Theme, file: string, ext: string, global: boolean): string {
  const ts = ext === "tsx";
  return clientFile([
    'import { useServerInsertedHTML } from "next/navigation";',
    `import { useState${ts ? ", type ReactNode" : ""} } from "react";`,
    'import { ServerStyleSheet, StyleSheetManager } from "styled-components";',
    ...(global ? [`import { GlobalStyle } from "${spec(th, file, "styled")}";`] : []),
    "",
    "// the style registry of styled-components' guide: the server's styles go out with the HTML",
    `export default function RefractRegistry({ children }${ts ? ": { children: ReactNode }" : ""}) {`,
    "  const [sheet] = useState(() => new ServerStyleSheet());",
    "  useServerInsertedHTML(() => {",
    "    const styles = sheet.getStyleElement();",
    "    sheet.instance.clearTag();",
    "    return <>{styles}</>;",
    "  });",
    ...(global ? ['  if (typeof window !== "undefined")', "    return (", "      <>", "        <GlobalStyle />", "        {children}", "      </>", "    );"] : ['  if (typeof window !== "undefined") return <>{children}</>;']),
    "  return (",
    "    <StyleSheetManager sheet={sheet.instance}>",
    ...(global ? ["      <GlobalStyle />"] : []),
    "      {children}",
    "    </StyleSheetManager>",
    "  );",
    "}",
  ]);
}

const CHILDREN = /^\{\s*(?:props\.)?children\s*\}$/;
/** The `{children}` of the root layout's `<html>`, with the elements around it. */
function childrenSlot(text: string): { start: number; end: number; above: readonly Jsx[] } | undefined {
  const bare = blank(text);
  const found: { start: number; end: number; above: readonly Jsx[] }[] = [];
  const html = /<html(?![\w-])/.exec(bare);
  const tree = html === null ? undefined : jsx(text, html.index);
  if (tree === undefined) return undefined;
  walk(tree, (el, above) => {
    for (const x of el.exprs) if (CHILDREN.test(text.slice(x.start, x.end))) found.push({ ...x, above: [...above, el] });
  });
  return found.length === 1 ? found[0] : undefined;
}
/** The layout's one `<body>`, when what it holds can be wrapped: all of it goes inside the registry, so what sits beside `{children}` gets its styles too. */
function bodyOf(text: string): Jsx | undefined {
  const bare = blank(text);
  const all = [...bare.matchAll(/<body(?![\w-])/g)];
  const body = all.length === 1 ? jsx(text, all[0]!.index) : undefined;
  if (body === undefined || body.openEnd === body.end || /dangerouslySetInnerHTML/.test(text.slice(body.start, body.openEnd))) return undefined;
  return /(?<![\w$-])children(?![\w$-])/.test(bare.slice(body.openEnd, body.end)) ? body : undefined;
}
/** `name` around everything in `<body>`; around `{children}` alone when there is nothing else in it. */
function intoBody(c: Ctx, layout: string, body: Jsx, name: string, path: string): { text: string; lines: string[] } {
  const text = c.cur(layout)!;
  const close = text.lastIndexOf("</", body.end - 1);
  const inner = text.slice(body.openEnd, close);
  const only = body.exprs.find((x) => CHILDREN.test(text.slice(x.start, x.end)));
  // comments are blanked, so a `{/* … */}` is an empty pair of braces
  if (only !== undefined && mask(inner).replace(/\{\s*\}/g, "").trim() === text.slice(only.start, only.end)) return intoLayout(c, layout, only, name, path, true);
  const st = scriptStyle(text);
  const line = `import ${name} from ${st.str(path)}${st.semi}`;
  let wrapped = `<${name}>${inner}</${name}>`;
  if (inner.includes("\n")) {
    const eol = eolOf(text);
    const indent = indentAt(text, body.start);
    const lines = inner.split(/\r?\n/);
    if (lines[lines.length - 1]!.trim() === "") lines.pop();
    if (lines[0]!.trim() === "") lines.shift();
    else lines[0] = `${indent}${st.unit}${lines[0]!.trim()}`;
    const child = /^[ \t]*/.exec(lines.find((l) => l.trim() !== "") ?? "")![0];
    // a string over several lines keeps its spaces: nothing is indented then
    const shift = !inner.includes("`") && !/=\s*(?:"[^"]*\n[^"]*"|'[^']*\n[^']*')/.test(inner);
    const held = lines.map((l) => (shift && l.trim() !== "" ? `${st.unit}${l}` : l)).join(eol);
    wrapped = `${eol}${child}<${name}>${eol}${held}${eol}${child}</${name}>${eol}${indent}`;
  }
  return { text: addImport(`${text.slice(0, body.openEnd)}${wrapped}${text.slice(close)}`, line), lines: [line, `<${name}> … </${name}> around everything in <body>`] };
}
/** The file an import of `spec` in `from` is: relative or `@/`, with or without an extension. */
function importedFile(cwd: string, from: string, s: string): string | undefined {
  const bases = s.startsWith("@/") ? [`src/${s.slice(2)}`, s.slice(2)] : s.startsWith(".") ? [posix(relative(cwd, resolve(cwd, dirname(from), s)))] : [];
  return bases.flatMap((b) => ["", ".tsx", ".ts", ".jsx", ".js", "/index.tsx", "/index.ts", "/index.jsx", "/index.js"].map((e) => `${b}${e}`)).find((f) => /\.[jt]sx?$/.test(f) && existsSync(join(cwd, f)));
}
/** Is `name`, as `file` imports it, the registry or a component whose file imports the registry? */
function holdsRegistry(c: Ctx, file: string, name: string, registries: readonly string[]): boolean {
  const from = (f: string, only?: string): string[] =>
    imports(c.cur(f) ?? "").flatMap((i) => {
      if (only !== undefined && !new RegExp(`(?<![\\w$])${only}(?![\\w$])`).test(i.statement.replace(/["'][^"']*["'][ \t]*;?$/, ""))) return [];
      const to = importedFile(c.i.cwd, f, i.spec);
      return to === undefined ? [] : [to];
    });
  return from(file, name.split(".")[0]!).some((f) => registries.includes(f) || from(f).some((g) => registries.includes(g)));
}

/** Writes `name` around or before the `{children}` of the layout. */
function intoLayout(c: Ctx, layout: string, slot: { start: number; end: number }, name: string, path: string, wrap: boolean): { text: string; lines: string[] } {
  const text = c.cur(layout)!;
  const st = scriptStyle(text);
  const line = `import ${name} from ${st.str(path)}${st.semi}`;
  const expr = text.slice(slot.start, slot.end);
  const own = text.slice(text.lastIndexOf("\n", slot.start - 1) + 1, slot.start).trim() === "";
  const used = wrap ? `<${name}>${expr}</${name}>` : `<${name} />${own ? `${eolOf(text)}${indentAt(text, slot.start)}` : ""}${expr}`;
  return { text: addImport(`${text.slice(0, slot.start)}${used}${text.slice(slot.end)}`, line), lines: [line, wrap ? `<${name}>${expr}</${name}>` : `<${name} />`] };
}

function wireAppRouter(c: Ctx, global: boolean): void {
  const layout = firstFile(c.i.cwd, entries("next", "app")!);
  if (layout === undefined) return todo(c, `add a style registry (${DOCS})${global ? " with <GlobalStyle /> in it" : ""} around {children} in your root layout (no app/layout file was found)`);
  const dir = dirname(layout);
  const ext = layout.slice(layout.lastIndexOf(".") + 1);
  const own = `${dir}/refract-registry.${ext}`;
  const styleFile = `${dir}/refract-global-style.${ext}`;
  const registries = sources(c.i.cwd, c.th.out).filter((f) => /\bServerStyleSheet\b/.test(c.cur(f) ?? "") && /\buseServerInsertedHTML\b/.test(c.cur(f) ?? ""));
  const text = c.cur(layout)!;
  const slot = childrenSlot(text);
  const wrapped = /<RefractRegistry[\s/>]/.test(blank(text));

  if (registries.length === 0 || (registries.length === 1 && registries[0] === own && !wrapped)) {
    // none yet: one of our own
    if (registries.length === 0) {
      const body = registryText(c.th, own, ext, global && renderedIn(c) === undefined);
      edit(c, own, body, `the style registry${body.includes("<GlobalStyle />") ? ", with <GlobalStyle />" : ""}`, body.trimEnd().split("\n"), true);
    }
    const line = `import RefractRegistry from "./refract-registry";`;
    const body = bodyOf(text);
    const out = body === undefined ? undefined : intoBody(c, layout, body, "RefractRegistry", "./refract-registry");
    if (out === undefined || !parses(c.ts, layout, out.text))
      return todo(c, `${layout}: add \`${line}\` and wrap everything in <body>: \`<RefractRegistry>{children}</RefractRegistry>\`, with whatever else <body> holds inside it too; components outside it get no server styles (init found no one <body> holding the children that it could wrap)`);
    return edit(c, layout, out.text, `the style registry around ${out.lines[1]!.includes("<body>") ? "everything in <body>" : "{children}"}`, out.lines);
  }
  keep(c, registries.includes(own) ? own : registries[0]!, "style registry present");
  if (!global) return;
  const present = renderedIn(c, registries.includes(own) && !wrapped ? own : undefined);
  if (present !== undefined) return keep(c, present, "<GlobalStyle /> present");
  if (!existsSync(join(c.i.cwd, styleFile))) {
    const body = clientFile([`import { GlobalStyle } from "${spec(c.th, styleFile, "styled")}";`, "", "// the theme's global styles, once: render this inside your style registry", "export default function RefractGlobalStyle() {", "  return <GlobalStyle />;", "}"]);
    edit(c, styleFile, body, "<GlobalStyle /> in a client file of its own", body.trimEnd().split("\n"), true);
  }
  const line = `import RefractGlobalStyle from "./refract-global-style";`;
  const inside = slot !== undefined && slot.above.some((el) => el.name === "RefractRegistry" || (el.name !== "" && /^[A-Z]/.test(el.name) && holdsRegistry(c, layout, el.name, registries)));
  const out = inside ? intoLayout(c, layout, slot, "RefractGlobalStyle", "./refract-global-style", false) : undefined;
  if (out === undefined || !parses(c.ts, layout, out.text))
    return todo(c, `${layout}: add \`${line}\` and render \`<RefractGlobalStyle />\` once inside your style registry (the layout does not show where the registry holds its children)`);
  edit(c, layout, out.text, "<GlobalStyle />, inside your style registry", out.lines);
}

// ---- Next: pages router ----
/** The body of `getInitialProps`, as styled-components' guide has it. A `.ts` file holds no JSX. */
const collect = (base: string, jsxFile: boolean, unit: string): string[] => [
  "const sheet = new ServerStyleSheet();",
  "const renderPage = ctx.renderPage;",
  "try {",
  `${unit}ctx.renderPage = () => renderPage({ enhanceApp: (App) => (props) => sheet.collectStyles(${jsxFile ? "<App {...props} />" : "createElement(App, props)"}) });`,
  `${unit}const initialProps = await ${base}.getInitialProps(ctx);`,
  `${unit}return { ...initialProps, styles: [initialProps.styles, sheet.getStyleElement()] };`,
  "} finally {",
  `${unit}sheet.seal();`,
  "}",
];
const documentText = (ts: boolean): string =>
  [
    `import Document${ts ? ", { type DocumentContext, type DocumentInitialProps }" : ""} from "next/document";`,
    'import { ServerStyleSheet } from "styled-components";',
    "",
    "// the server's styled-components styles go out with the HTML",
    "export default class RefractDocument extends Document {",
    `  static async getInitialProps(ctx${ts ? ": DocumentContext" : ""})${ts ? ": Promise<DocumentInitialProps>" : ""} {`,
    ...collect("Document", true, "  ").map((l) => `    ${l}`),
    "  }",
    "}",
    "",
  ].join("\n");

/** What an existing `_document` needs: the imports and `getInitialProps`, for a function as a property of it, for a class as a static method. `edit`: the shape is one init can put them into. */
function documentParts(text: string, file: string): { imports: string[]; method: string[]; inClass: boolean; edit?: { open?: number } } {
  const bare = blank(text);
  const st = scriptStyle(text);
  const typed = /\.tsx?$/.test(file);
  const jsxFile = !file.endsWith(".ts");
  const fromNext = imports(text).filter((i) => i.spec === "next/document");
  const imported = fromNext.map((i) => /^\s*import\s+(?!type[\s{])([A-Za-z_$][\w$]*)\s*(?:,|from\b)/.exec(i.statement)?.[1]).find((n) => n !== undefined);
  const exportsName = (name: string): boolean => new RegExp(`(?:^|\\n)[ \\t]*export\\s+default\\s+${name}[ \\t]*;?[ \\t]*(?=\\r?\\n|$)`).test(bare);
  const cls = /(?:^|\n)[ \t]*(export\s+default\s+)?class\s+([A-Za-z_$][\w$]*)\s+extends\s+([A-Za-z_$][\w$.]*)\s*/.exec(bare);
  const inline = /(?:^|\n)[ \t]*export\s+default\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/.exec(bare)?.[1];
  const named = [...bare.matchAll(/(?:^|\n)(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]!).find(exportsName);
  const fn = cls === null ? (inline ?? named) : undefined;
  let base = cls?.[3] ?? imported;
  const lines: string[] = [];
  const add = (l: string): void => void lines.push(`${l}${st.semi}`);
  add(`import { ServerStyleSheet } from ${st.str("styled-components")}`);
  const context = typed && !/\bDocumentContext\b/.test(mask(text));
  if (base === undefined) {
    base = /\bNextDocument\b/.test(bare) ? "RefractBaseDocument" : "NextDocument";
    add(`import ${base}${context ? ", { type DocumentContext }" : ""} from ${st.str("next/document")}`);
  } else if (context) add(`import type { DocumentContext } from ${st.str("next/document")}`);
  if (!jsxFile && !/\bcreateElement\b/.test(mask(text))) add(`import { createElement } from ${st.str("react")}`);
  const unit = st.unit;
  const inner = collect(base, jsxFile, unit).map((l) => `${unit}${l}`);
  const ctx = `ctx${typed ? ": DocumentContext" : ""}`;
  const inClass = cls !== null;
  const method = inClass ? [`static async getInitialProps(${ctx}) {`, ...inner, "}"] : [`${fn ?? "Document"}.getInitialProps = async (${ctx}) => {`, ...inner, "};"];
  // only into a shape init knows: no `getInitialProps` yet, and a class that extends Next's own Document
  let into: { open?: number } | undefined;
  if (!/\bgetInitialProps\b/.test(bare)) {
    const open = cls === null ? -1 : cls.index + cls[0].length;
    if (cls !== null && cls[3] === imported && bare[open] === "{" && (cls[1] !== undefined || exportsName(cls[2]!))) into = { open };
    else if (cls === null && fn !== undefined) into = {};
  }
  return { imports: lines, method, inClass, ...(into !== undefined && { edit: into }) };
}
function wireDocument(c: Ctx, file: string): void {
  const text = c.cur(file)!;
  if (/\bServerStyleSheet\b/.test(blank(text))) return keep(c, file, "ServerStyleSheet present");
  const d = documentParts(text, file);
  if (d.edit !== undefined) {
    const eol = eolOf(text);
    const unit = indentUnit(text);
    const open = d.edit.open;
    let next = open === undefined ? `${text.trimEnd()}${eol}${eol}${d.method.join(eol)}${eol}` : `${text.slice(0, open + 1)}${eol}${d.method.map((l) => `${unit}${l}`).join(eol)}${eol}${text.slice(open + 1)}`;
    for (const line of d.imports) next = addImport(next, line);
    if (parses(c.ts, file, next)) return edit(c, file, next, "the server's styles in the HTML (ServerStyleSheet)", [...d.imports, ...d.method]);
  }
  const where = d.inClass ? "the imports at the top, the method in your class" : "the imports at the top, the rest after your component";
  const block = [...d.imports, "", ...d.method].map((l) => (l === "" ? "" : `      ${l}`)).join("\n");
  c.items.push({ kind: "warn", what: `${file}: init did not edit it, and the server HTML has no styles until these lines are in it (${where}; with a getInitialProps of your own, merge the two; ${DOCS}):\n${block}` });
}

/** The tree `_app` returns: the one outermost element after `return` or `=>` that holds `<Component`. */
function appTree(text: string): Jsx | string {
  const bare = mask(text);
  if (/\bclass\s+\w*\s*extends\b/.test(bare)) return "a class component";
  const found: Jsx[] = [];
  for (const m of bare.matchAll(/(?:\breturn|=>)[\s(]*(?=<)/g)) {
    const el = jsx(text, m.index + m[0].length);
    if (el !== undefined && /<Component(?![\w$])/.test(bare.slice(el.start, el.end)) && !found.some((f) => f.start <= el.start && f.end >= el.end)) found.push(el);
  }
  return found.length === 1 ? found[0]! : "no one returned tree with <Component /> was found";
}

function wirePages(c: Ctx, global: boolean): void {
  const dirs = ["pages", "src/pages"];
  const dir = dirs.find((d) => existsSync(join(c.i.cwd, d)));
  if (dir === undefined) return todo(c, `render <GlobalStyle /> once in your _app, and collect the server's styles in _document with ServerStyleSheet (${DOCS}): no pages folder was found`);
  const exts = ["tsx", "jsx", "js", "ts"];
  const typed = c.cur("tsconfig.json") !== undefined;
  const ext = typed ? "tsx" : "js";
  const app = firstFile(c.i.cwd, exts.map((e) => `${dir}/_app.${e}`));
  const present = renderedIn(c);
  if (!global) {
    /* the stylesheet holds the global styles */
  } else if (present !== undefined) keep(c, present, "<GlobalStyle /> present");
  else if (app === undefined) {
    const file = `${dir}/_app.${ext}`;
    const body = [
      ...(typed ? ['import type { AppProps } from "next/app";'] : []),
      `import { GlobalStyle } from "${spec(c.th, file, "styled")}";`,
      "",
      `export default function App({ Component, pageProps }${typed ? ": AppProps" : ""}) {`,
      "  return (",
      "    <>",
      "      <GlobalStyle />",
      "      <Component {...pageProps} />",
      "    </>",
      "  );",
      "}",
      "",
    ].join("\n");
    edit(c, file, body, "created: <GlobalStyle />, once for every page", body.trimEnd().split("\n"), true);
  } else {
    const text = c.cur(app)!;
    const tree = appTree(text);
    if (typeof tree === "string") manualGlobal(c, app, tree);
    else {
      const { local, line } = globalImport(c.th, app, text);
      const next = addImport(beside(text, tree, local), line);
      if (!parses(c.ts, app, next)) manualGlobal(c, app, "the edit would not parse, so nothing was changed");
      else edit(c, app, next, "<GlobalStyle />, once for every page", [line, `<${local} />`]);
    }
  }
  const document = firstFile(c.i.cwd, exts.map((e) => `${dir}/_document.${e}`));
  if (document === undefined) {
    const body = documentText(typed);
    edit(c, `${dir}/_document.${ext}`, body, "created: the server's styles in the HTML (ServerStyleSheet)", body.trimEnd().split("\n"), true);
  } else wireDocument(c, document);
}
// ---- next.config: compiler.styledComponents ----
/** The object literal that opens at `open`, as `insertMember` reads it, with the text of each member. */
function objectAt(t: string, open: number): { box: Box; members: string[] } | undefined {
  const end = skipBracket(t, open);
  if (end < 0) return undefined;
  const box: Box = { open, close: end - 1, starts: [], ends: [] };
  const members: string[] = [];
  let i = skip(t, open + 1);
  while (i < box.close) {
    const start = i;
    let last = i;
    while (i < box.close && t[i] !== ",") {
      if ("([{".includes(t[i]!)) i = skipBracket(t, i);
      else if (`"'\``.includes(t[i]!)) i = skipString(t, i);
      else i++;
      if (i < 0) return undefined;
      last = i;
      i = skip(t, i);
    }
    box.starts.push(start);
    box.ends.push(last);
    members.push(t.slice(start, last));
    i = skip(t, i + 1);
  }
  return { box, members };
}
/** Is the object closed at `close` the whole config: followed by closing brackets, `satisfies`, `as` or the end of the statement, and by no `)(` (then it is a plugin's own options)? */
function endsConfig(bare: string, close: number): boolean {
  let i = close + 1;
  let newline = false;
  for (;;) {
    const space = /^\s*/.exec(bare.slice(i))![0];
    newline ||= space.includes("\n");
    i += space.length;
    const rest = bare.slice(i);
    const type = /^(?:satisfies|as)\s+[\w$.]+(?:<[^<>()]*>)?/.exec(rest);
    if (rest === "" || rest.startsWith(";")) return true;
    if (rest.startsWith(")") || rest.startsWith("]") || /^,\s*\)/.test(rest)) {
      i++;
      newline = false;
    } else if (type !== null) i += type[0].length;
    else return newline && /^[A-Za-z_$}]/.test(rest);
  }
}
/** The `{` of the config a next.config exports: written there, or held by the variable that is, through wrappers. */
function configAt(text: string): number | undefined {
  const bare = blank(text);
  const whole = (open: number): number | undefined => {
    const end = skipBracket(text, open);
    return end > 0 && endsConfig(bare, end - 1) ? open : undefined;
  };
  const exported = /(?:export\s+default|module\.exports\s*=)\s*/.exec(bare);
  if (exported === null) return undefined;
  const from = exported.index + exported[0].length;
  const chain = /^(?:[A-Za-z_$][\w$]*\s*\(\s*)*/.exec(bare.slice(from))![0].length;
  const i = from + chain;
  if (bare[i] === "{") return whole(i);
  const name = /^[A-Za-z_$][\w$]*/.exec(bare.slice(i))?.[0];
  if (name === undefined) return undefined;
  // the declaration at the top level: one inside a function is another variable
  const depth = (to: number): number => [...bare.slice(0, to)].reduce((d, ch) => d + ("([{".includes(ch) ? 1 : ")]}".includes(ch) ? -1 : 0), 0);
  const decl = [...bare.matchAll(new RegExp(`\\b(?:const|let|var)\\s+${name}\\s*(?::[^=;]+)?=\\s*(?=\\{)`, "g"))].find((m) => depth(m.index) === 0);
  return decl === undefined ? undefined : whole(decl.index + decl[0].length);
}
function wireCompiler(c: Ctx): void {
  const file = [...c.files.keys()].find((f) => NEXT_CONFIG_FILES.includes(f)) ?? firstFile(c.i.cwd, NEXT_CONFIG_FILES);
  const option = "compiler: { styledComponents: true }";
  if (file === undefined) return edit(c, "next.config.mjs", `export default {\n  ${option},\n};\n`, "created: the styled-components compiler transform", [option], true);
  const text = c.cur(file)!;
  const manual = (why: string): void => todo(c, `${file}: add \`${option}\` to the config (${why}; without it \`next dev\` can log a hydration mismatch)`);
  const open = configAt(text);
  const config = open === undefined ? undefined : objectAt(text, open);
  if (config === undefined) return manual("the config is not a plain object");
  const style = { ...scriptStyle(text), trailing: true };
  const at = config.members.findIndex((m) => /^["']?compiler["']?\s*:/.test(m));
  let target = config;
  let member = (ind: string | null): string => (ind === null ? option : `compiler: {\n${ind}${style.unit}styledComponents: true,\n${ind}}`);
  if (at !== -1) {
    const brace = config.box.starts[at]! + /^["']?compiler["']?\s*:\s*/.exec(config.members[at]!)![0].length;
    const inner = text[brace] === "{" ? objectAt(text, brace) : undefined;
    if (inner === undefined) return manual("compiler is not a plain object");
    const set = inner.members.find((m) => /^["']?styledComponents["']?(?![\w$])/.test(m));
    if (set !== undefined) return keep(c, file, /:\s*false$/.test(set) ? "compiler.styledComponents is false: switched off, so `next dev` can log a hydration mismatch after an edit" : "compiler.styledComponents present");
    target = inner;
    member = () => "styledComponents: true";
  } else if (config.members.some((m) => /^compiler\s*(?:$|\()/.test(m))) return manual("compiler is not a plain property");
  if (target.members.some((m) => m.startsWith("..."))) return manual("the object spreads another one, which may set it");
  const next = insertMember(text, target.box, member, style.unit);
  if (!parses(c.ts, file, next)) return manual("the edit would not parse, so nothing was changed");
  edit(c, file, next, "the styled-components compiler transform", [at === -1 ? option : "styledComponents: true"]);
}

// ---- the plan ----
/** `styled/fonts.css`, written by the build when the theme has font faces: imported where the app's root is, unless the css adapter's `fonts.css` is. */
function wireFonts(c: Ctx, file: string): void {
  if (!existsSync(join(c.i.cwd, c.th.out, "styled", "fonts.css"))) return;
  const text = c.cur(file);
  if (text === undefined || imports(text).some((i) => isThemeFile(i.spec, at(c.th, file), "styled/fonts.css"))) return;
  const st = scriptStyle(text);
  const line = `import ${st.str(spec(c.th, file, "styled/fonts.css"))}${st.semi}`;
  edit(c, file, insertFirstImport(text, line), "the theme's font faces", [line]);
}

/** A theme entry the folder of which is not `<out>/styled`. */
function ownFolder(cwd: string): boolean {
  const config = firstFile(cwd, ["refract.config.ts", "refract.config.js", "refract.config.mjs", "refract.config.json"]);
  return config !== undefined && /\{[^{}]*use["']?\s*:\s*["'](?:@refractkit\/)?styled-components["'][^{}]*\b(?:name|theme|out)["']?\s*:|\{[^{}]*\b(?:name|theme|out)["']?\s*:[^{}]*use["']?\s*:\s*["'](?:@refractkit\/)?styled-components["']/.test(read(cwd, config) ?? "");
}

/** Adds the styled-components wiring to a plan of the app's. Reads files only. */
export async function planStyled(i: WireInput, base: WirePlan, d: StyledDecision): Promise<WirePlan> {
  const files = new Map(base.files);
  const items: WireItem[] = [...base.items];
  let ts: Ts | undefined;
  if (i.noTypescript !== true) {
    try {
      ts = await loadTypescriptFrom(i.cwd);
    } catch {
      ts = undefined;
    }
  }
  const named = i.link ?? i.published;
  const th: Theme = { cwd: i.cwd, out: i.outDir ?? "refract", alias: d.alias, ...(named !== undefined && { name: named.name }) };
  const cur = (rel: string): string | undefined => files.get(rel) ?? read(i.cwd, rel);
  const part = (label: string, manual: string, fn: (c: Ctx) => void): void => {
    const c: Ctx = { i, ts, th, cur, files: new Map(files), items: [] };
    try {
      fn(c);
      for (const [k, v] of c.files) files.set(k, v);
      items.push(...c.items);
    } catch (e) {
      items.push({ kind: "not-yet", what: `${label}: ${manual} (could not be planned: ${e instanceof Error ? e.message.split("\n")[0] : String(e)})` });
    }
  };
  const blocked = styledBlocked(i.cwd, i.pkg);
  if (blocked !== undefined) {
    items.push({ kind: "not-yet", what: blocked });
    return { items, files };
  }
  const global = d.loadedBy === undefined;
  const entryFile = firstFile(i.cwd, entries(i.framework, i.router) ?? []);
  if (global && entryFile !== undefined && themeRef(cur(entryFile) ?? "", at(th, entryFile), "theme.css", "import") !== undefined)
    items.push({ kind: "not-yet", what: `${entryFile} still loads theme.css, which the config's adapters no longer build: remove that line, <GlobalStyle /> replaces it` });
  const manual = `render \`<GlobalStyle />\` from \`${spec(th, "src/main.tsx", "styled")}\` once, at your app's root`;
  if (d.loadedBy !== undefined) {
    const from = d.loadedBy === "css" ? "theme.css" : "the Sass theme";
    part("styled-components", manual, (c) => {
      keep(c, from, `the theme's global styles load once, from ${from}, as the ${d.loadedBy === "css" ? "css" : "scss"} adapter is listed too: <GlobalStyle /> is not rendered`);
      const twice = renderedIn(c);
      if (twice !== undefined) c.items.push({ kind: "warn", what: `the theme's global styles load twice, from ${from} and from <GlobalStyle /> in ${twice}: remove one` });
    });
  }
  if ((i.framework === "vite" || i.framework === "next") && ownFolder(i.cwd)) {
    items.push({ kind: "not-yet", what: `${manual} (the config's styled-components instance has settings of its own: init does not know its folder)` });
  } else if (i.framework === "vite") {
    if (global) part("root", manual, wireViteRoot);
    const entry = firstFile(i.cwd, entries("vite", undefined)!);
    if (d.loadedBy !== "css" && entry !== undefined) part("fonts", "import styled/fonts.css once", (c) => wireFonts(c, entry));
  } else if (i.framework === "next") {
    const app = i.router === "app";
    part("style registry", `add a style registry (${DOCS})${global ? " with <GlobalStyle />" : ""}`, (c) => (app ? wireAppRouter(c, global) : wirePages(c, global)));
    if (app && ["pages", "src/pages"].some((dir) => existsSync(join(i.cwd, dir, "_app.tsx")) || existsSync(join(i.cwd, dir, "_app.jsx")) || existsSync(join(i.cwd, dir, "_app.js"))))
      items.push({ kind: "not-yet", what: `this app has a pages folder too: ${manual} in its _app, and collect the styles in _document (${DOCS})` });
    part("next.config", "add `compiler: { styledComponents: true }`", wireCompiler);
    const entry = firstFile(i.cwd, entries("next", i.router)!);
    if (d.loadedBy !== "css" && entry !== undefined) part("fonts", "import styled/fonts.css once", (c) => wireFonts(c, entry));
  } else if (global) items.push({ kind: "not-yet", what: `render \`<GlobalStyle />\` once, at your app's root, beside your app: \`import { GlobalStyle } from "${th.name ?? `./${th.out}`}/styled";\` (the path is relative to that file)` });
  return { items, files };
}
