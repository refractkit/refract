// M1.T6.S20: the CSS toolchain check. Three tools (Lightning CSS, cssnano default preset, esbuild's css loader) minify what refract-css prints for the goldens; `analyse` compares a printed file with its minified form (the @layer statement, the rule order per layer, the functions and the toggle expressions); the browser half runs `layersConformance` with the adapter wrapped by `through(tool)`.
import { pathToFileURL } from "node:url";
import { transform as esbuildTransform } from "esbuild";
import { transform as lightningTransform } from "lightningcss";
import cssnano from "cssnano";
import postcss from "postcss";
import type { AtRule, Container, Rule } from "postcss";
import { build } from "@refractkit/core/build";
import { defineAdapter } from "@refractkit/core/adapter";
import { css } from "@refractkit/css";
import { golden } from "@theme-registry/theme-fixtures";
import { numberTheme } from "./parity.ts";
import { withPage } from "./index.ts";
import type { Engine } from "./index.ts";

/** The three version floors: Chrome and Edge 125, Safari 18, Firefox 128. */
export const FLOORS = { lightning: { chrome: 125 << 16, edge: 125 << 16, safari: 18 << 16, firefox: 128 << 16 }, esbuild: ["chrome125", "edge125", "safari18", "firefox128"] } as const;

export type ToolName = "lightningcss" | "cssnano" | "esbuild";
export const TOOLS: Record<ToolName, (code: string, path: string) => Promise<string>> = {
  lightningcss: async (code, path) => lightningTransform({ filename: path, code: Buffer.from(code), minify: true, targets: FLOORS.lightning }).code.toString(),
  cssnano: async (code) => (await postcss([cssnano()]).process(code, { from: undefined })).css,
  esbuild: async (code) => (await esbuildTransform(code, { loader: "css", minify: true, target: [...FLOORS.esbuild] })).code,
};
/** Lightning CSS at Vite 8.1.5's default build target (`baseline-widely-available`: Chrome and Edge 111, Firefox 114, Safari 16.4, iOS 16.4), which is what Vite's CSS minifier runs with when `build.cssTarget` is not set. Static check only. */
export const lightningAtViteDefault = async (code: string, path: string): Promise<string> =>
  lightningTransform({ filename: path, code: Buffer.from(code), minify: true, targets: { chrome: 111 << 16, edge: 111 << 16, firefox: 114 << 16, safari: (16 << 16) | (4 << 8), ios_saf: (16 << 16) | (4 << 8) } }).code.toString();
/** cssnano with rule merging off (cssnano 10: `options.merge.rules`), for hand-written CSS in the same layer as Refract's. Static check only. */
export const cssnanoOptOut = async (code: string): Promise<string> => (await postcss([cssnano({ options: { merge: { rules: false } } })]).process(code, { from: undefined })).css;

/** The adapter with every printed css file passed through `tool`. */
export const through = (tool: ToolName) =>
  defineAdapter({
    ...css,
    print: async (model, core, ctx) => Promise.all(((await css.print(model, core, ctx)) ?? []).map(async (f) =>
      typeof f.contents === "string" && f.path.endsWith(".css") ? { ...f, contents: await TOOLS[tool]!(f.contents, f.path) } : f)),
  });

type R = Record<string, unknown>;
const load = async (...p: string[]): Promise<R> => ((await import(pathToFileURL(golden(...p)).href)) as { default: R }).default;

export interface Case { name: string; theme: () => Promise<R>; prefix: string; instance: R }
/** The goldens: the worked example (one file and the island), its `files: "components"` build, extras, harmony. */
export const CASES: Case[] = [
  { name: "worked + island (single file)", theme: () => load("theme", "theme.ts"), prefix: "df", instance: { forcedColors: true } },
  { name: "worked, files: components", theme: () => load("theme", "theme.ts"), prefix: "df", instance: { forcedColors: true, files: "components" } },
  { name: "extras", theme: () => load("extras", "theme", "extras.ts"), prefix: "ex", instance: { skip: ["keyframes", "animation", "transition"] } },
  { name: "number functions (pow, round, scale calc)", theme: async () => numberTheme().theme, prefix: "df", instance: {} },
  { name: "harmony", theme: () => load("harmony", "theme", "harmony.ts"), prefix: "hm", instance: {} },
];

/** The css files the adapter prints for a case, `{ path: text }`. The island file of the worked example is built as an island of the root. */
export async function printed(c: Case): Promise<Record<string, string>> {
  const themes = c.name.startsWith("worked") ? [{ name: "root", theme: await c.theme() }, { name: "blue", theme: await load("theme", "brand-blue.ts"), route: "island" }] : undefined;
  const r = await build((await c.theme()) as never, { prefix: c.prefix, adapters: [{ use: "css", ...c.instance }], ...(themes !== undefined && { themes }) } as never, { adapters: { css } } as never);
  const bad = r.messages.filter((m) => m.level === "error");
  if (bad.length > 0) throw new Error(`${c.name}: ${bad.map((m) => m.code).join(", ")}`);
  const out = (r.outputs["css"] ?? {}) as Record<string, string>;
  return Object.fromEntries(Object.entries(out).filter(([k, v]) => k.endsWith(".css") && typeof v === "string"));
}

/** Counted before and after. `calc` is not: a tool drops the `calc()` around an argument of another math function (`round(calc(a * 1.37), 2px)` as `round(a * 1.37, 2px)`), the same value; the browser reads decide that one. */
const FUNCS = ["pow", "round", "mod", "oklch", "min", "max", "clamp", "color-mix", "light-dark", "env", "attr"] as const;
const norm = (s: string): string => s.replace(/\s+/g, " ").trim();
/** A selector or at-rule parameter with what the tools rewrite equal (white space, the quotes in `[a="b"]`, `::before` as `:before`). */
const key = (t: string): string => t.replace(/\s+/g, "").replace(/="([^"\]]*)"/g, "=$1").replace(/::(before|after)/g, ":$1");
const statementOf = (root: Container): string[] => {
  const first = (root.nodes ?? []).find((n): n is AtRule => n.type === "atrule" && n.name === "layer" && n.nodes === undefined);
  return first === undefined ? [] : first.params.split(",").map(norm);
};
/** Every style rule as the list of its selectors, each keyed by the at-rule chain above it (`@layer`, `@media`, ...) and the selector with the spelling the tools change removed. */
const ruleKeys = (root: Container): string[][] => {
  const out: string[][] = [];
  root.walkRules((rule: Rule) => {
    const chain: string[] = [];
    for (let p = rule.parent; p && p.type !== "root"; p = p.parent) if (p.type === "atrule") chain.unshift(`@${(p as AtRule).name}${key((p as AtRule).params)}`);
    out.push(rule.selector.split(/,(?![^(]*\))/).map((sel) => `${chain.join(">")}|${key(sel)}`));
  });
  return out;
};
/** Where the minified rules stand against the source's. A rule of the output may join neighbours with one body (`.a{x} .b{x}` as `.a,.b{x}`) and may sort its selector list; it may not move a selector past another rule's of its layer. Returns the first break, or undefined. */
const orderBreak = (before: Container, after: Container): string | undefined => {
  const seen = new Map<string, number>();
  const at = new Map<string, number>();
  ruleKeys(before).flat().forEach((k, i) => { const n = (seen.get(k) ?? 0) + 1; seen.set(k, n); at.set(`${k}#${n}`, i); });
  const used = new Map<string, number>();
  const lasts = new Map<string, number>(); // by layer: between two layers their order decides, not the rules' (Lightning CSS moves a block up to the statement that names its layer)
  for (const rule of ruleKeys(after)) {
    const layer = /@layer[^>|]*/.exec(rule[0]!)?.[0] ?? "";
    const last = lasts.get(layer) ?? -1;
    const pos = rule.map((k) => { const n = (used.get(k) ?? 0) + 1; used.set(k, n); return at.get(`${k}#${n}`); });
    if (pos.some((x) => x === undefined)) return `a selector the source has not: ${rule[pos.indexOf(undefined)]}`;
    const p = (pos as number[]).sort((x, y) => x - y);
    if (p[0]! <= last) return `${rule.join(", ")} stands before a rule that was above it`;
    if (p[p.length - 1]! - p[0]! + 1 !== p.length) return `${rule.join(", ")} joins rules that were not neighbours`;
    lasts.set(layer, p[p.length - 1]!);
  }
  return undefined;
};
/** Every layer name in the order it first appears (statements and blocks): the order the cascade takes. */
const layerOrder = (root: Container): string[] => {
  const seen: string[] = [];
  root.walkAtRules("layer", (r) => { for (const n of r.params.split(",").map(norm).filter((x) => x !== "")) if (!seen.includes(n)) seen.push(n); });
  return seen;
};
const count = (text: string, fn: string): number => (text.match(new RegExp(`(?<![\\w-])${fn}\\(`, "g")) ?? []).length;

export interface Analysis {
  /** The file still opens with the one `@layer` statement, the same list in the same order. */
  statementKept: boolean;
  statement: [string[], string[]];
  /** The layers in first-appearance order are the same list (the cascade order holds even when the statement is split or moved). */
  layerOrderKept: boolean;
  /** Rules in the source order that the tool dropped, merged or moved. `moved` is true when the tool's rule list is not a subsequence-equal list of the source's. */
  rulesBefore: number;
  rulesAfter: number;
  orderKept: boolean;
  firstDifference?: string;
  functions: Record<string, [number, number]>;
  functionsKept: string[];
  functionsChanged: string[];
}

/** Compares a printed file with its minified form. */
export function analyse(before: string, after: string): Analysis {
  const a = postcss.parse(before), b = postcss.parse(after);
  const sa = statementOf(a), sb = statementOf(b);
  const ra = ruleKeys(a).flat(), rb = ruleKeys(b).flat();
  const firstDifference = orderBreak(a, b);
  const orderKept = firstDifference === undefined;
  const functions: Record<string, [number, number]> = {};
  for (const f of FUNCS) functions[f] = [count(before, f), count(after, f)];
  const changed = FUNCS.filter((f) => functions[f]![0] !== functions[f]![1]);
  const first = (r: Container): AtRule | undefined => r.nodes?.find((n): n is AtRule => n.type === "atrule");
  const opens = (r: Container): boolean => { const f = first(r); return f?.name === "layer" && f.nodes === undefined; };
  return { statementKept: sa.length > 0 && opens(b) && sa.join() === sb.join(), statement: [sa, sb], layerOrderKept: layerOrder(a).join() === layerOrder(b).join(), rulesBefore: ra.length, rulesAfter: rb.length, orderKept, ...(firstDifference !== undefined && { firstDifference }), functions, functionsKept: FUNCS.filter((f) => !changed.includes(f)), functionsChanged: [...changed] };
}


// ---- the sheet read: markup generated from the selectors, computed styles in two viewports and two schemes, coverage of the rules

/** Numbers equal within `rel` (relative; 0 is exact) and the rest of the text equal. Lightning CSS reads numbers as 32-bit floats (`281.2883` is printed `281.287994`: about 6 significant digits). */
export function sameText(a: string, b: string, rel: number): boolean {
  if (a === b) return true;
  if (a.replace(/\b0(px|%)/g, "0") === b.replace(/\b0(px|%)/g, "0") && /^(0(px|%)?\s*)+$/.test(a.trim()) && /^(0(px|%)?\s*)+$/.test(b.trim())) return true; // a position of 0 in px or % is the same place (Lightning CSS writes `background: x` as `0 0`)
  if (rel === 0) return false;
  const NUM = /-?\d*\.?\d+(?:e[+-]?\d+)?/gi;
  if (a.replace(NUM, "#") !== b.replace(NUM, "#")) return false;
  const x = a.match(NUM)!, y = b.match(NUM)!;
  return x.every((n, i) => { const u = Number(n), v = Number(y[i]); return Math.abs(u - v) <= rel * Math.max(Math.abs(u), Math.abs(v), 1e-9); });
}

interface El { html: string; selector: string }
/** One compound selector (`button.a[x="y"]:where(.b):disabled`) as an element's tag, classes and attributes; `where`/`is` arguments without a combinator merge in, `not`, `has` and the states are dropped (`states` collects them). */
function compound(text: string, into: { tag: string; classes: string[]; attrs: string[] }, states: string[]): void {
  const re = /^(?:([a-zA-Z][\w-]*)|\.(-?[_a-zA-Z][\w-]*)|#([\w-]+)|\[([^\]=~|^$*]+)(?:[~|^$*]?=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]|::?([a-zA-Z-]+)(\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))?)/;
  let rest = text;
  while (rest !== "") {
    const m = re.exec(rest);
    if (m === null) { rest = rest.slice(1); continue; }
    rest = rest.slice(m[0].length);
    if (m[1] !== undefined) into.tag = m[1];
    else if (m[2] !== undefined) into.classes.push(m[2]);
    else if (m[4] !== undefined) into.attrs.push(`${m[4]}="${m[5] ?? m[6] ?? m[7] ?? ""}"`);
    else if (m[8] !== undefined) {
      const name = m[8].toLowerCase();
      const arg = m[9]?.slice(1, -1) ?? "";
      if ((name === "where" || name === "is") && !/[\s>+~]/.test(arg.split(/,(?![^(]*\))/)[0]!.trim().replace(/\([^)]*\)/g, ""))) compound(arg.split(/,(?![^(]*\))/)[0]!.trim(), into, states);
      else if (name === "disabled") { into.tag = "button"; into.attrs.push("disabled=\"\""); }
      else if (/^(hover|active|focus|focus-visible|focus-within)$/.test(name)) states.push(name);
    }
  }
}
/** The elements one selector needs: its compounds from left to right joined by their combinators; a descendant combinator is written as 0, 1 and 2 plain divs between (so `:not(a > b)` forms are met too). */
function elementsFor(selector: string): El[] {
  const states: string[] = [];
  const parts: { comb: string; text: string }[] = [];
  let depth = 0, cur = "", comb = "";
  const flush = (): void => { if (cur.trim() !== "") parts.push({ comb: comb || " ", text: cur.trim() }); cur = ""; comb = ""; };
  for (const ch of selector.replace(/::?(before|after|placeholder|selection|marker|backdrop|first-line|first-letter)\b/g, "")) {
    if (ch === "(" || ch === "[") depth++;
    if (ch === ")" || ch === "]") depth--;
    if (depth === 0 && /[\s>+~]/.test(ch)) { if (cur.trim() !== "") flush(); if (ch !== " ") comb = ch; continue; }
    cur += ch;
  }
  flush();
  const out: El[] = [];
  for (const gap of [0, 1, 2]) {
    let html = "", closing = "";
    parts.forEach((part, i) => {
      const spec = { tag: "div", classes: [] as string[], attrs: [] as string[] };
      compound(part.text, spec, states);
      const c = part.comb;
      if (i > 0 && c === " ") for (let g = 0; g < gap; g++) { html += "<div>"; closing = "</div>" + closing; }
      const open = `<${spec.tag}${spec.classes.length > 0 ? ` class="${spec.classes.join(" ")}"` : ""}${spec.attrs.map((a) => ` ${a}`).join("")}>`;
      if (i > 0 && (c === "+" || c === "~")) { html += open + `</${spec.tag}>`; /* a sibling follows its sibling: the previous element is closed below */ return; }
      html += open; closing = `</${spec.tag}>` + closing;
    });
    // siblings: `a + b` was written as `<a>..</a>`? keep it simple: the compounds are nested; a `+`/`~` selector gets its own flat pair
    if (parts.some((p) => p.comb === "+" || p.comb === "~")) {
      const flat = parts.map((part) => { const spec = { tag: "div", classes: [] as string[], attrs: [] as string[] }; compound(part.text, spec, states); return `<${spec.tag}${spec.classes.length > 0 ? ` class="${spec.classes.join(" ")}"` : ""}${spec.attrs.map((a) => ` ${a}`).join("")}></${spec.tag}>`; }).join("");
      out.push({ html: flat, selector });
      break;
    }
    out.push({ html: html + closing, selector });
  }
  return out;
}

export interface Markup { html: string; vars: string[]; scoped: string[]; containers: string[]; count: number }
/** The page body for a sheet: every selector of every style rule as elements (see `elementsFor`), inside one container wrapper that carries every container name the sheet queries. */
export function markupFor(sheet: string): Markup {
  const root = postcss.parse(sheet);
  const seen = new Set<string>();
  const items: string[] = [];
  const containers = new Set<string>();
  root.walkAtRules("container", (r) => { const n = /^([a-zA-Z][\w-]*)\s*(?:\(|$)/.exec(r.params.trim()); if (n !== null && n[1] !== "not") containers.add(n[1]!); });
  root.walkRules((rule) => {
    if (rule.parent?.type === "atrule" && /keyframes$/i.test((rule.parent as AtRule).name)) return;
    for (const sel of rule.selector.split(/,(?![^(]*\))/).map((x) => x.trim())) {
      if (seen.has(sel) || /^:root(?![\w-])/.test(sel)) continue;
      seen.add(sel);
      for (const e of elementsFor(sel)) items.push(e.html);
    }
  });
  const vars = [...new Set(sheet.match(/--[\w-]+/g) ?? [])];
  const scoped = new Set<string>();
  root.walkRules((rule) => { if (/\./.test(rule.selector)) rule.walkDecls((d) => { if (d.prop.startsWith("--")) scoped.add(d.prop); }); });
  const wrapper = `<div id="host" style="container-type:inline-size;${containers.size > 0 ? `container-name:${[...containers].join(" ")};` : ""}width:600px">`;
  return { html: `${wrapper}${items.map((h, i) => `<section data-g="${i}">${h}</section>`).join("")}</div>`, vars, scoped: [...scoped], containers: [...containers], count: items.length };
}

/** `matched`: rules a generated element matches (a state or pseudo-element rule by its element); `unmatched`: none does; `states`: rules under `:hover`, `:active` or `:focus*`, whose declarations a static page does not read (the layers form does). */
export interface Read { values: Record<string, string>; props: string[]; matched: string[]; unmatched: string[]; states: string[] }
const PROBES = ["color", "width", "transition-duration", "transition-timing-function", "font-family", "font-weight", "box-shadow", "border-top-width", "line-height", "z-index"];

/** Reads a sheet in one page (the markup is made from `source`, the sheet itself by default): for each of light/dark and each viewport width, the computed properties of every generated element (and its `::before` and `::after`), and the custom properties by typed probes (the root's and, for the ones a class rule sets, each element's). */
export async function readSheet(engine: Engine, sheet: string, widths: readonly number[] = [600, 1100], source: string = sheet): Promise<Read> {
  const m = markupFor(source); // the markup comes from the source sheet, so a minified sheet is read on the same elements
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>${sheet}</style></head><body>${m.html}</body></html>`;
  return withPage(engine, html, async (page) => {
    const values: Record<string, string> = {};
    let props: string[] = [];
    for (const scheme of ["light", "dark"] as const) for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme: scheme });
      const r = await page.evaluate(({ vars, scoped, probes }) => {
        const out: Record<string, string> = {};
        const probe = document.createElement("i");
        const sig = (host: Element, v: string): string => {
          host.appendChild(probe);
          const res: string[] = [];
          for (const p of probes) { probe.style.cssText = ""; probe.style.setProperty(p, `var(${v})`); res.push(getComputedStyle(probe).getPropertyValue(p)); }
          probe.remove();
          return res.join("|");
        };
        for (const v of vars) out[`:root ${v}`] = sig(document.documentElement, v);
        const names: string[] = [];
        const cs0 = getComputedStyle(document.documentElement);
        for (let k = 0; k < cs0.length; k++) if (!cs0[k]!.startsWith("--")) names.push(cs0[k]!);
        document.querySelectorAll("section[data-g]").forEach((sec) => {
          const g = sec.getAttribute("data-g")!;
          sec.querySelectorAll("*").forEach((el, i) => {
            for (const pseudo of [undefined, "::before", "::after"]) {
              const s = getComputedStyle(el, pseudo);
              if (pseudo !== undefined && s.getPropertyValue("content") === "none") continue;
              out[`${g}.${i}${pseudo ?? ""}`] = names.map((n) => s.getPropertyValue(n)).join("\u0001");
            }
            for (const v of scoped) out[`${g}.${i} ${v}`] = sig(el, v);
          });
        });
        out["#names"] = names.join(",");
        return out;
      }, { vars: m.vars, scoped: m.scoped, probes: PROBES });
      props = r["#names"]!.split(",");
      delete r["#names"];
      for (const [k, v] of Object.entries(r)) values[`${scheme} ${width} ${k}`] = v;
    }
    const cover = await page.evaluate(() => {
      const matched: string[] = [], unmatched: string[] = [], states: string[] = [];
      const walk = (rules: CSSRuleList): void => {
        for (const r of Array.from(rules)) {
          if (r instanceof CSSStyleRule) {
            const STATE = /:(?:hover|active|focus-visible|focus-within|focus)\b/g;
            if (STATE.test(r.selectorText)) states.push(r.selectorText);
            const parts = r.selectorText.split(/,(?![^(]*\))/).map((x) => x.replace(/::?(before|after|placeholder|selection|marker|backdrop|first-line|first-letter)\b/g, "").replace(/:where\(\s*:(?:hover|active|focus-visible|focus-within|focus)\s*\)/g, ":where(*)").replace(STATE, "").trim()).filter((x) => x !== "");
            let ok = parts.length === 0;
            for (const sel of parts) { try { if (document.querySelector(sel) !== null || document.documentElement.matches(sel)) ok = true; } catch { /* an invalid selector matches nothing */ } }
            (ok ? matched : unmatched).push(r.selectorText);
          } else if (r instanceof CSSKeyframesRule) continue;
          else if ("cssRules" in r) walk((r as CSSGroupingRule).cssRules);
        }
      };
      for (const sh of Array.from(document.styleSheets)) walk(sh.cssRules);
      return { matched, unmatched, states };
    });
    return { values, props, ...cover };
  });
}

/** Rules (selectors) no generated element matches, minus the ones a static page cannot reach and the reason: a root attribute variant (one document has one root), a `:not(...)` the markup could not meet. */
export function unreachable(sel: string): string | undefined {
  if (/^:root\[/.test(sel)) return "root attribute variant: one page has one root";
  return undefined;
}

/** Reads `before` and `after` (the same sheet minified) in `engine` and returns the differences (`[]`: computed styles equal at both widths in light and dark). `rel`: 0 is exact; Lightning CSS needs 1e-5 (32-bit numbers). */
export async function compareSheets(engine: Engine, before: string, after: string, rel = 0): Promise<string[]> {
  const [a, b] = [await readSheet(engine, before), await readSheet(engine, after, [600, 1100], before)];
  const diffs: string[] = [];
  for (const k of new Set([...Object.keys(a.values), ...Object.keys(b.values)])) {
    const x = a.values[k], y = b.values[k];
    if (x === undefined || y === undefined) { diffs.push(`${k}: only in ${x === undefined ? "after" : "before"}`); continue; }
    if (sameText(x, y, rel)) continue;
    const xs = x.split("\u0001"), ys = y.split("\u0001");
    const bad = xs.map((v, i) => [a.props[i]!, v, ys[i]] as const).filter(([, v, w]) => !sameText(v, w ?? "", rel));
    diffs.push(bad.length > 0 ? `${k}: ${bad.slice(0, 3).map(([p, v, w]) => `${p} ${v} vs ${w}`).join("; ")}` : `${k}: ${x} vs ${y}`);
  }
  return diffs;
}

/** The three mutations the sheet read must see in extras: two same-layer rules swapped, one declaration changed in an axis rule, the `@container` rules dropped. Each returns the mutated sheet. */
export const MUTATIONS: Record<string, (sheet: string) => string[]> = {
  "an axis rule's declaration changed": (sheet) => {
    const root = postcss.parse(sheet);
    let done = false;
    root.walkRules((r) => { if (!done && /:where\(\[data-[\w-]+="?[\w-]+"?\]\)/.test(r.selector) && /\.\w/.test(r.selector)) r.walkDecls((d) => { if (!done && !d.prop.startsWith("--")) { d.value = "73px"; done = true; } }); });
    return [root.toString()];
  },
  "the @container rules dropped": (sheet) => { const root = postcss.parse(sheet); root.walkAtRules("container", (r) => { r.remove(); }); return [root.toString()]; },
  "two same-layer rules swapped": (sheet) => {
    // every pair of nodes (a rule, or a media/container block) of one layer block that set a property in common on a common class; the caller takes the first whose swap the read sees
    const info = (n: Container): { props: Set<string>; classes: Set<string> } => {
      const props = new Set<string>(), classes = new Set<string>();
      n.walkDecls((d) => { props.add(d.prop); });
      const sels: string[] = [];
      if (n.type === "rule") sels.push((n as Rule).selector);
      n.walkRules((r) => { sels.push(r.selector); });
      for (const x of sels) for (const m of x.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) classes.add(m[1]!);
      return { props, classes };
    };
    const out: string[] = [];
    const count = (() => { let c = 0; postcss.parse(sheet).walkAtRules("layer", () => { c++; }); return c; })();
    for (let L = 0; L < count; L++) {
      const probe = postcss.parse(sheet);
      let layer: AtRule | undefined; let k = 0;
      probe.walkAtRules("layer", (r) => { if (k++ === L) layer = r; });
      const kids = ((layer as AtRule | undefined)?.nodes ?? []).filter((n) => n.type === "rule" || n.type === "atrule") as Container[];
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
        const [x, y] = [info(kids[i]!), info(kids[j]!)];
        if (![...x.props].some((p) => y.props.has(p)) || ![...x.classes].some((c) => y.classes.has(c))) continue;
        const root = postcss.parse(sheet);
        let lay: AtRule | undefined; let q = 0;
        root.walkAtRules("layer", (r) => { if (q++ === L) lay = r; });
        const ks = ((lay as AtRule | undefined)?.nodes ?? []).filter((n) => n.type === "rule" || n.type === "atrule");
        const [a, b] = [ks[i]!, ks[j]!];
        const ca = a.clone(), cb = b.clone();
        a.replaceWith(cb); b.replaceWith(ca);
        out.push(root.toString());
        if (out.length >= 24) return out;
      }
    }
    return out;
  },
};

/** `pages/layers-devtools.css`: the worked example's `theme.css` and island file as the build prints them. */
export async function devtoolsCss(): Promise<string> {
  const files = await printed(CASES[0]!);
  return [files["theme.css"]!, files["scopes/blue.css"]!].join("\n");
}

// ---- the load-order read: the components build and its island file, in two orders

const KINDS = ["", "soft", "outline", "ghost"];
const buttons = (extra = ""): string => KINDS.map((k) => `<button class="df-button" ${k !== "" ? `data-df-button-kind="${k}"` : ""} ${extra}><span class="df-button-icon">i</span>b</button>`).join("");
const BODY = `${buttons()}${buttons("disabled")}${buttons('aria-pressed="true"')}<section data-df-brand="blue">${buttons()}${buttons('aria-pressed="true"')}</section><section data-df-theme="dark">${buttons()}</section><a href="#">a</a><h1>h</h1>`;

/** The worked example's three files (`files: "components"`: `theme.css`, `components/button.css`, `scopes/blue.css`), each as its own `<style>`, read on a body of buttons in every state and scope: every computed property of every element. */
export async function readFiles(engine: Engine, sheets: readonly string[]): Promise<Record<string, string>> {
  const html = `<!doctype html><html><head><meta charset="utf-8">${sheets.map((x) => `<style>${x}</style>`).join("")}</head><body>${BODY}</body></html>`;
  return withPage(engine, html, async (page) => page.evaluate(() => {
    const r: Record<string, string> = {};
    [...Array.from(document.querySelectorAll("body *")), document.documentElement].forEach((el, i) => { const s = getComputedStyle(el); for (let k = 0; k < s.length; k++) if (!s[k]!.startsWith("--")) r[`${i} ${s[k]}`] = s.getPropertyValue(s[k]!); });
    return r;
  }));
}
/** The three printed files of the components build, by path. */
export async function componentFiles(): Promise<Record<string, string>> {
  const f = await printed(CASES[1]!);
  return { theme: f["theme.css"]!, button: f["components/button.css"]!, island: f["scopes/blue.css"]! };
}
