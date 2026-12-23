// What a v1 file adds to the report and to the written files (step 224, Q1238): the file names of the child themes, and the items of what the read found. Everything in a v1 file is converted by the run that
// follows (it is a 0.1 raw theme in DTCG form) or listed here: the generated tokens whose value was not compared, 0.1's own warnings, the metadata 0.1's reader never carried, and one `rename` per child.
import { basename, dirname, extname, join } from "node:path";
import type { ReportItem } from "../types.js";
import type { V1Read } from "./read.js";

/** The child of one context, as the CLI writes it. */
export interface Kid {
  modifier: string;
  context: string;
  /** The file written, as the run shows paths. */
  out: string;
  /** Its file name (the base's folder holds it). */
  file: string;
}

const SAFE = /[^A-Za-z0-9._-]/g;
/** The file of each context: `<out stem>.<context><ext>` beside the base; the modifier joins the name when two contexts share one, and a name outside letters, digits, `.`, `_` and `-` is written with `-`. A string says why it cannot be done. */
export function childFiles(outPath: string, contexts: readonly { modifier: string; context: string }[]): { modifier: string; context: string; path: string; renamed: boolean }[] | string {
  const ext = extname(outPath);
  const stem = basename(outPath, ext);
  const dir = dirname(outPath);
  const plain = contexts.map((c) => ({ ...c, safe: c.context.replace(SAFE, "-") }));
  const count = new Map<string, number>();
  for (const c of plain) count.set(c.safe, (count.get(c.safe) ?? 0) + 1);
  const named = plain.map((c) => {
    const unique = count.get(c.safe) === 1 && c.safe !== "" && c.safe !== "." && c.safe !== "..";
    const safe = unique ? c.safe : `${c.modifier.replace(SAFE, "-")}.${c.safe}`;
    return { modifier: c.modifier, context: c.context, path: join(dir, `${stem}.${safe}${ext}`), renamed: safe !== c.context };
  });
  const seen = new Set<string>();
  for (const n of named) {
    if (seen.has(n.path)) return `two contexts would be written to ${basename(n.path)} (the \`${n.modifier}\` context \`${n.context}\` and another)`;
    seen.add(n.path);
  }
  return named;
}

const some = (at: readonly string[]): string => `${at.slice(0, 5).join("; ")}${at.length > 5 ? `; and ${at.length - 5} more` : ""}`;

/** What the trial build says of the generated tokens: the ids the written theme's rule does not make (0.1's `generated-not-produced`), or `undefined` when the written theme had errors and no model was built to ask. */
export type Produced = { notProduced: readonly string[] } | undefined;

export function v1Items(read: V1Read, named: string, baseFile: string, kids: readonly (Kid & { renamed: boolean })[], produced: Produced): ReportItem[] {
  const src = { file: named };
  const items: ReportItem[] = [];
  const r = read.report;
  const parts = [`${r.tokens} tokens`, ...(r.generated.length > 0 ? [`${r.generated.length} generated`] : []), ...(r.extensionOnly.length > 0 ? [`${r.extensionOnly.length} values only the extension holds`] : []), ...(r.modes.length > 0 ? [`${r.modes.length} mode context${r.modes.length === 1 ? "" : "s"} folded into modes (${r.modes.join(", ")})`] : [])];
  items.push({ kind: "done", path: "(theme)", source: src, what: `${named} carries 0.1's profile (version 1): it is read back to the 0.1 raw theme it was written from (${parts.join(", ")}) and migrated as that theme${read.files.length > 0 ? `; the token files the resolver's order merges are ${read.files.join(", ")}` : ""}`, fix: "", entries: [] });
  // a generated token is made again from its group's settings (the rule wins, as in 0.1); 0.1 compared the file's value with the rule's and warned on a difference, and migrate cannot run 0.1's generators
  if (r.generated.length > 0) {
    const gone = new Set(produced?.notProduced ?? []);
    const made = r.generated.filter((g) => !gone.has(g));
    if (made.length > 0)
      items.push({
        kind: "done",
        path: "(generated tokens)",
        source: src,
        what: `${made.length} token${made.length === 1 ? " is" : "s are"} marked generated in the file: not written, as in 0.1, because the rule of its group's settings makes ${made.length === 1 ? "it" : "them"}; the value the file holds was not compared with what the rule produces (0.1 warned when they differed, and migrate cannot run 0.1's generators)${produced === undefined ? "; the written theme has errors, so which of them its rules make was not checked either" : ""}`,
        fix: "if the file was edited by hand, build the written theme and compare those tokens with the file's values: the rule's value stands",
        entries: [...made],
      });
    if (gone.size > 0)
      items.push({
        kind: "dropped",
        path: "(generated tokens)",
        source: src,
        what: `${gone.size} token${gone.size === 1 ? " is" : "s are"} marked generated in the file, but the written theme's rules do not make ${gone.size === 1 ? "it" : "them"} (0.1 warned generated-not-produced and dropped ${gone.size === 1 ? "it" : "them"} too)`,
        fix: "write the token by hand in the written theme if you need it",
        entries: [...gone],
      });
  }
  for (const d of r.diagnostics) items.push({ kind: "check", path: d.path, source: src, what: `${d.severity === "error" ? "" : "warning: "}0.1's reader said (${d.code}): ${d.message}`, fix: "fix it in the written theme, or in the design tool that wrote the file", entries: [] });
  for (const o of read.outside)
    items.push({ kind: "check", path: o, source: src, what: `the resolver names ${o}, which is outside its folder: it was read because it is inside the project folder`, fix: "check the file is meant to be part of the theme", entries: [] });
  for (const u of read.unused)
    items.push({
      kind: "dropped",
      path: `${u.kind}.${u.name}`,
      source: src,
      what: `the resolver's ${u.kind === "sets" ? "set" : "modifier"} \`${u.name}\` is not in its resolutionOrder: 0.1 read it as nothing, and migrate does too${u.files.length > 0 ? ` (it names ${u.files.join(", ")}, which were not read)` : ""}`,
      fix: `add it to the order in the resolver and migrate again, or remove it`,
      entries: [],
    });
  for (const c of read.contextLost)
    for (const w of c.what)
      items.push({
        kind: "dropped",
        path: w,
        source: src,
        what: `the \`${c.modifier}\` context \`${c.context}\` ${c.as === "modes" ? "(a mode)" : "(a child theme)"} says more of ${w} than its token values: ${c.as === "modes" ? "a mode entry holds token values only, so it was not written" : "a document-level key is no property, so the child does not hold it"}`,
        fix: `write it by hand in the written theme${c.as === "modes" ? " (a token's modes table or a mode's own entry)" : ""}`,
        entries: [],
      });
  if (read.hint !== undefined) items.push({ kind: "check", path: "(theme)", source: src, what: `${named} is a token file: ${read.hint}`, fix: `refract migrate <the resolver>`, entries: [] });
  for (const l of read.lost) {
    items.push({
      kind: "dropped",
      path: l.what,
      source: src,
      what:
        l.what === "name"
          ? `the file carries names in ${l.at.length} place${l.at.length === 1 ? "" : "s"} (${some(l.at)}): 0.1's reader did not carry them into the raw theme, and migrate does not either`
          : l.what === "$extensions"
          ? `the file carries other tools' extensions (${(l.keys ?? []).join(", ")}) in ${l.at.length} place${l.at.length === 1 ? "" : "s"} (${some(l.at)}): 0.1's reader did not carry them into the raw theme, and migrate does not either`
          : `the file carries ${l.what} in ${l.at.length} place${l.at.length === 1 ? "" : "s"} (${some(l.at)}): 0.1's reader did not carry ${l.what === "$description" ? "descriptions" : "deprecations"} into the raw theme, and migrate does not either`,
      fix: l.what === "name" ? "write the name in the written theme's $description if you want it kept" : l.what === "$extensions" ? "write the ones you want kept as $extensions on the token in the written theme (a vendor key with a dot)" : l.what === "$description" ? "write the descriptions you want kept as $description on the domain key or the token in the written theme" : "mark the tokens deprecated again in the written theme if the tools reading it use that",
      entries: [],
    });
  }
  for (const k of kids) {
    items.push({
      kind: "rename",
      path: k.file,
      source: src,
      what: `the \`${k.modifier}\` context \`${k.context}\` is now a child theme: ${k.out}${k.renamed ? " (the context's name is written with - for the characters a file name keeps)" : ""}, a theme that extends ${baseFile} and holds the properties the context changed`,
      fix: `build ${k.file} as a theme of its own (a \`themes\` entry in refract.config.ts, or refract build on the file); to switch at runtime instead, make \`${k.context}\` a brand mode by hand`,
      entries: [],
    });
  }
  return items;
}
