// shared-classes: `check.shared-classes` (`refract check`): the class strings an app's files write by hand with a part's own class and not the shared classes the part has under `strategy: "atomic"`. Such an element
// loses the styles of each class it lacks, and nothing else says so. A false report is worse than a missed one, so a string counts only where the reader of `unknown.ts` takes it as classes (an attribute, a class helper's
// call), never in prose, data or a comment, and:
//  - none of the part's shared classes in the whole expression: said, with whatever is filled in at run time beside it. A helper's string and the manifest's start with the part's own class, so next to one the class is needless
//  - some of them missing: said of an attribute whose whole value is that string, with nothing filled in
//  - a class that starts as a shared one, which the part does not have and no file of the app defines: said
import { eachClassString, NOT_CODE } from "./unknown.js";

/** How many different strings one file's message names, how many classes and lines each, and how many whole strings its fix gives. */
const LISTED = 10;
const NAMED = 3;
const FILLED = /\$\{|\{\{|<[?%]/;

export interface SharedClassProblem {
  file: string;
  line: number;
  problem: string;
  fix: string;
}
interface Found {
  line: number;
  parts: string[];
  missing: string[];
  old: string[];
  whole: string[];
}

/** `themes`: per theme, each part's own class → the class string of the part. A string is right when it is right for one of them. */
export function sharedClassProblems(files: Iterable<{ file: string; text: string }>, themes: readonly ReadonlyMap<string, string>[], prefix: string): SharedClassProblem[] {
  const lead = `${prefix}_`;
  const defines = new RegExp(`\\.(${lead.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[\\p{L}\\p{N}_-]|\\\\.)*)`, "gu");
  const defined = new Set<string>();
  const found = new Map<string, Found[]>();
  for (const { file, text } of files) {
    for (const m of text.includes(`.${lead}`) ? text.matchAll(defines) : []) defined.add(m[1]!.replace(/\\(.)/g, "$1"));
    if (NOT_CODE.test(file) || !text.includes(`${prefix}-`)) continue;
    const units = new Map<number, { strings: { names: Set<string>; line: number; whole: boolean }[]; names: Set<string> }>();
    eachClassString(file, text, ({ body, start, unit, alone, asks, lineAt }) => {
      if (asks) return;
      // a name that runs on into a value (`t-card${size}`) is another name
      const names = new Set(body.split(/[\s"'`{}(),;[\]]+/).filter((n) => n !== "" && !n.endsWith("$")).map((n) => n.replace(/:+$/, "")));
      let u = units.get(unit);
      if (u === undefined) units.set(unit, (u = { strings: [], names: new Set() }));
      for (const n of names) u.names.add(n);
      if ([...names].some((n) => themes.some((t) => t.has(n)))) u.strings.push({ names, line: lineAt(start), whole: alone && !FILLED.test(body) && !/["'`]/.test(body) });
    });
    for (const { strings, names: all } of units.values())
      for (const { names, line, whole } of strings) {
        let best: Found | undefined;
        for (const theme of themes) {
          const parts = [...names].filter((n) => theme.has(n));
          if (parts.length === 0) continue;
          const sharedOf = (part: string): string[] => theme.get(part)!.split(" ").slice(1);
          const wanted = new Set(parts.flatMap(sharedOf));
          const missing = new Set(parts.flatMap((p) => (whole || !sharedOf(p).some((c) => all.has(c)) ? sharedOf(p).filter((c) => !all.has(c)) : [])));
          const old = [...names].filter((n) => n.startsWith(lead) && !wanted.has(n));
          if (best === undefined || missing.size + old.length < best.missing.length + best.old.length) best = { line, parts, missing: [...missing], old, whole: parts.map((p) => theme.get(p)!) };
        }
        if (best === undefined || best.missing.length + best.old.length === 0) continue;
        const list = found.get(file);
        if (list === undefined) found.set(file, [best]);
        else list.push(best);
      }
  }
  const some = (xs: readonly string[]): string => `${xs.slice(0, NAMED).join(", ")}${xs.length > NAMED ? ` and ${xs.length - NAMED} more` : ""}`;
  return [...found].flatMap(([file, list]) => {
    const wrong = list.map((x) => ({ ...x, old: x.old.filter((c) => !defined.has(c)) })).filter((x) => x.missing.length + x.old.length > 0);
    if (wrong.length === 0) return [];
    // the same string in several places is said once, with its lines
    const said = new Map<string, { parts: string; what: string; lines: number[] }>();
    for (const x of wrong) {
      const parts = x.parts.join(" and ");
      const what = [...(x.missing.length > 0 ? [`lacks ${some(x.missing)}`] : []), ...(x.old.length > 0 ? [`has ${some(x.old)}, not a class of the part now`] : [])].join(" and ");
      const same = said.get(`${parts} ${what}`);
      if (same === undefined) said.set(`${parts} ${what}`, { parts, what, lines: [x.line] });
      else if (same.lines[same.lines.length - 1] !== x.line) same.lines.push(x.line);
    }
    const shown = [...said.values()].slice(0, LISTED).map(({ parts, what, lines }) => `${parts} (line${lines.length > 1 ? "s" : ""} ${some(lines.map(String))}) ${what}`);
    const strings = [...new Set(wrong.flatMap((x) => x.whole))];
    return [
      {
        file,
        line: wrong[0]!.line,
        problem: `class strings written by hand that are not the parts' under strategy "atomic": ${shown.join("; ")}${said.size > LISTED ? `; and ${said.size - LISTED} more` : ""}`,
        fix: `take the class string from the component's helper, or write all of it: ${strings.slice(0, NAMED).map((s) => JSON.stringify(s)).join(", ")}${strings.length > NAMED ? ", … (the others are in manifest.json)" : ""}`,
      },
    ];
  });
}
