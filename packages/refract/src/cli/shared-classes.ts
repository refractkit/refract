// shared-classes: `check.shared-classes` (`refract check`): a class attribute an app's file writes by hand with a part's own class and not the shared classes the part has under `strategy: "atomic"`.
// Such an element loses the styles of each class it lacks, and nothing else says so. Only the text of a `class` or `className` attribute is read, and only one that holds a part's own class: a false report is worse than
// a missed one. An attribute with a value filled in at run time (`${…}`, `{{…}}`, `{…}`, `<?…`) may get the classes there, so what it lacks is not said. A string copied whole from the manifest is right.
import { posix } from "node:path";

export interface SharedClassProblem {
  file: string;
  line: number;
  problem: string;
  fix: string;
}
const ATTRIBUTE = /(?<![\w-])class(?:Name)?\s*=\s*(?:\{\s*)?(["'`])([^]*?)\1/g;
const FILLED = /\$\{|\{|<[?%]/;
const some = (xs: readonly string[]): string => `${xs.slice(0, 3).join(", ")}${xs.length > 3 ? ` and ${xs.length - 3} more` : ""}`;

/** The problems of one file's text. `themes`: per theme built as atomic, each part's own class → the class string of the part; an attribute is right when it is right for one of them. */
export function sharedClassProblems(file: string, text: string, themes: readonly ReadonlyMap<string, string>[], prefix: string): SharedClassProblem[] {
  const out: SharedClassProblem[] = [];
  const lead = `${prefix}_`;
  for (const m of text.matchAll(ATTRIBUTE)) {
    const names = new Set(m[2]!.split(/\s+/).filter(Boolean));
    const filled = FILLED.test(m[2]!);
    let best: { parts: string[]; missing: string[]; old: string[]; whole: string } | undefined;
    for (const theme of themes) {
      const parts = [...names].filter((n) => theme.has(n));
      if (parts.length === 0) continue;
      const wanted = new Set(parts.flatMap((p) => theme.get(p)!.split(" ").slice(1)));
      const missing = filled ? [] : [...wanted].filter((c) => !names.has(c));
      const old = [...names].filter((n) => n.startsWith(lead) && !wanted.has(n) && !FILLED.test(n));
      if (best === undefined || missing.length + old.length < best.missing.length + best.old.length) best = { parts, missing, old, whole: parts.map((p) => theme.get(p)!).join(" ") };
    }
    if (best === undefined || best.missing.length + best.old.length === 0) continue;
    const said = [...(best.missing.length > 0 ? [`lacks ${some(best.missing)}`] : []), ...(best.old.length > 0 ? [`has ${some(best.old)}, which the part does not`] : [])].join(" and ");
    out.push({
      file: file.split("\\").join(posix.sep),
      line: text.slice(0, m.index).split("\n").length,
      problem: `a class attribute with ${best.parts.join(" and ")} ${said}: under strategy "atomic" an element shows only the shared classes it carries`,
      fix: `take the class string from the component's helper, or write all of it: ${JSON.stringify(best.whole)}`,
    });
  }
  return out;
}
