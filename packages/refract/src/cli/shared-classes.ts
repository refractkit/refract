// shared-classes: `check.shared-classes` (`refract check`): the class strings an app's files write by hand with a part's own class and not the shared classes the part has under `strategy: "atomic"`. Such an element
// loses the styles of each class it lacks, and nothing else says so. A false report is worse than a missed one, so a string counts only where the reader of `unknown.ts` takes it as classes (an attribute, a class helper's
// call), never in a prose or data file or a comment, and:
//  - none of the part's shared classes in the whole expression or elsewhere in the element's tag: said, with whatever is filled in at run time beside it. A helper's string and the manifest's start with the part's own class, so next to one the class is needless
//  - some of them missing: said of an attribute whose whole value is that string, with nothing filled in and no other class attribute in the tag
//  - a class that starts as a shared one, which the part does not have and no file of the app defines: said
import { eachClassString, NOT_CODE } from "./unknown.js";

/** How many different strings one file's message names, how many classes and lines each, and how many whole strings its fix gives. */
const LISTED = 10;
const NAMED = 3;
/** A value the template fills in: `${…}`, `{{…}}`, `{…}`, `{% … %}`, `<?…`, `<%…`, Razor's `@Model.Css`. */
const FILLED = /\{|<[?%]|(?:^|\s)@\w/;
/** How much of a tag is read on each side of a string, and its class attributes. */
const TAG = 2000;
const CLASSES = /(?<![\w$-])class(?:Name)?(?=\s*[=:.\]])|\bngClass\b/g;

/** The tag a string stands in, or nothing: `<div class="…" :class="…"`. A `>` of an arrow or a comparison inside an expression may end it early. */
function tagAround(text: string, from: number, to: number): string {
  const before = text.slice(Math.max(0, from - TAG), from);
  const open = before.lastIndexOf("<");
  if (open < 0 || !/^<[a-zA-Z]/.test(before.slice(open)) || /(?<!=)>/.test(before.slice(open))) return "";
  const after = text.slice(to, to + TAG);
  const close = after.search(/(?<!=)>/);
  return before.slice(open) + text.slice(from, to) + (close < 0 ? after : after.slice(0, close));
}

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
  /** Something else stands beside the string: a value, another class attribute. */
  beside: boolean;
}

/** `themes`: per theme, each part's own class → the class string of the part. A string is right when it is right for one of them. */
export function sharedClassProblems(files: Iterable<{ file: string; text: string }>, themes: readonly ReadonlyMap<string, string>[], prefix: string): SharedClassProblem[] {
  const lead = `${prefix}_`;
  const defines = new RegExp(`\\.(${lead.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[\\p{L}\\p{N}_-]|\\\\.)*)`, "gu");
  const defined = new Set<string>();
  const known = new Set(themes.flatMap((t) => [...t.values()].flatMap((s) => s.split(" ").slice(1))));
  const found = new Map<string, Found[]>();
  /** Whether the names hold all the shared classes of the theme's parts among them, and no other. */
  const right = (names: ReadonlySet<string>, theme: ReadonlyMap<string, string>): boolean => {
    const wanted = new Set([...names].flatMap((n) => theme.get(n)?.split(" ").slice(1) ?? []));
    return [...wanted].every((c) => names.has(c)) && [...names].every((n) => !n.startsWith(lead) || wanted.has(n));
  };
  for (const { file, text } of files) {
    for (const m of text.includes(`.${lead}`) ? text.matchAll(defines) : []) defined.add(m[1]!.replace(/\\(.)/g, "$1"));
    if (NOT_CODE.test(file) || (prefix !== "" && !text.includes(`${prefix}-`))) continue;
    const units = new Map<number, { strings: { names: Set<string>; line: number; whole: boolean; from: number; to: number }[]; names: Set<string> }>();
    eachClassString(file, text, ({ body, start, after, unit, alone, asks, lineAt }) => {
      if (asks) return;
      // a name that runs on into a value (`t-card${size}`) is another name
      const names = new Set(body.split(/[\s"'`{}(),;[\]]+/).filter((n) => n !== "" && !n.endsWith("$")).map((n) => n.replace(/:+$/, "")));
      let u = units.get(unit);
      if (u === undefined) units.set(unit, (u = { strings: [], names: new Set() }));
      for (const n of names) u.names.add(n);
      const first = [...names].find((n) => themes.some((t) => t.has(n)));
      if (first !== undefined) u.strings.push({ names, line: lineAt(start + body.indexOf(first)), whole: alone && !FILLED.test(body) && !/["'`]/.test(body), from: start, to: after });
    });
    for (const { strings, names: all } of units.values())
      for (const { names, line, whole: alone, from, to } of strings) {
        let best: Found | undefined;
        // right as it stands for one theme: the tag is not read
        if (themes.some((t) => [...names].some((n) => t.has(n)) && right(names, t))) continue;
        const tag = tagAround(text, from, to);
        const whole = alone && (tag.match(CLASSES)?.length ?? 0) < 2;
        const has = (c: string): boolean => all.has(c) || tag.includes(c);
        const bare = ![...names].some((n) => n.startsWith(lead));
        for (const theme of themes) {
          const parts = [...names].filter((n) => theme.has(n));
          if (parts.length === 0) continue;
          const sharedOf = (part: string): string[] => theme.get(part)!.split(" ").slice(1);
          const wanted = new Set(parts.flatMap(sharedOf));
          const missing = new Set(parts.flatMap((p) => (whole || !sharedOf(p).some(has) ? sharedOf(p).filter((c) => !has(c)) : [])));
          // with no prefix a class of the app's own may start with `_` too, so only one that is some part's counts
          const old = [...names].filter((n) => n.startsWith(lead) && !wanted.has(n) && (prefix !== "" || known.has(n)));
          const wrong = missing.size + old.length;
          // the own class alone says nothing of which theme it is for: the first one's string, unless it is right for another
          if (best === undefined || wrong === 0 || (!bare && wrong < best.missing.length + best.old.length)) best = { line, parts, missing: [...missing], old, whole: parts.map((p) => theme.get(p)!), beside: !whole };
          if (wrong === 0) break;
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
        fix: `take the class string from the component's helper, or write all of it: ${strings.slice(0, NAMED).map((s) => JSON.stringify(s)).join(", ")}${strings.length > NAMED ? ", … (the others are in manifest.json)" : ""}${wrong.some((x) => x.beside && x.missing.length > 0) ? "; beside a helper's string, drop the class written by hand" : ""}`,
      },
    ];
  });
}
