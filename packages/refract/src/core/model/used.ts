// The tokens something reads (ADR 0007 decision 8, Q1008, Q1017): what `tokens: "used"` prints. One pass over the finished model: the roots are the tokens a rule reads (part, mixin, global and
// structural rules, with the declarations that vary by mode), and the tokens a scanned file names as `var(--<prefix>-…)`; the closure adds what a kept token reads (an alias, a `join`, a derivation's
// sources, a live tree, a mode's own value). Modes do not matter: a kept token is kept with every mode value. The scan itself (the files, the globs) is the CLI's; core only maps the names back.
// A utility class is a rule, so it is a root too: the caller leaves out of `model.rules` the classes an instance does not print.
import { variableName } from "../names/index.js";
import type { Expr, ThemeModel, Token } from "./types.js";

/** How a variable is spelled, for mapping a scanned name back to its token. */
export interface UsedNaming {
  /** The config's prefix: the one the CSS adapter prints with. */
  readonly prefix: string;
  /** The variable namespaces (`namespaceTable`). */
  readonly namespaces: Readonly<Record<string, string>>;
  /** Whether a kind prints no variable (a keyframes token): a scanned name never maps to one. */
  readonly named?: (kind: string) => boolean;
  /** The brand-mode brands' models: their tokens read too, so what a brand's value reads stays. */
  readonly brands?: readonly ThemeModel[];
  /** Token paths kept whatever the rules and the scan read (a `tokens: { keep }` match): roots of the closure. */
  readonly keep?: ReadonlySet<string>;
}

/** The token paths an expression reads, added to `out`. */
function readsOf(e: Expr, out: Set<string>): void {
  switch (e.kind) {
    case "ref":
      out.add(e.path);
      return;
    case "derive":
      for (const a of e.args) readsOf(a, out);
      return;
    case "struct":
      for (const layer of e.layers) for (const v of Object.values(layer)) readsOf(v, out);
      return;
    case "fluid":
      readsOf(e.small, out);
      readsOf(e.large, out);
      return;
    case "var":
      if (e.fallback !== undefined) readsOf(e.fallback, out);
      return;
    default:
      return;
  }
}

/** The tokens of `model` (and its brands) that something reads: the paths to print under `tokens: "used"`. `scanVars` are the custom-property names found in the scanned files (`--x-colors-accent`). */
export function usedTokens(model: ThemeModel, scanVars: readonly string[], naming: UsedNaming): Set<string> {
  const used = new Set<string>();
  for (const rule of [...model.rules, ...(model.scopes ?? []).flatMap((s) => s.rules ?? [])]) {
    for (const d of rule.declarations) readsOf(d.value, used);
    for (const v of rule.varying ?? []) {
      for (const c of v.cells) readsOf(c.value, used);
      if (v.base !== undefined) readsOf(v.base, used);
    }
  }
  for (const p of naming.keep ?? []) used.add(p);
  // a kind that prints no variable (an `@keyframes` block) is never trimmed: it has no `var()` to read it by, and its reader names it
  if (naming.named !== undefined) for (const t of model.tokens) if (naming.named(t.kind)) used.add(t.path);
  // a scanned name maps back through the one speller the printers use
  if (scanVars.length > 0) {
    const byName = new Map<string, string>();
    for (const t of model.tokens) if (naming.named?.(t.kind) !== true) byName.set(variableName(t.path, { prefix: naming.prefix, namespaces: naming.namespaces }), t.path);
    for (const v of scanVars) {
      const path = byName.get(v);
      if (path !== undefined) used.add(path);
    }
  }
  // the closure: a kept token keeps what its value, its mode values and its recorded reads name, unless it prints resolved (in the theme and in every brand)
  const reading = new Map<string, Token[]>();
  for (const layer of [model, ...(naming.brands ?? [])])
    for (const t of layer.tokens) {
      const list = reading.get(t.path);
      if (list === undefined) reading.set(t.path, [t]);
      else list.push(t);
    }
  const queue = [...used];
  while (queue.length > 0) {
    const path = queue.pop()!;
    const next = new Set<string>();
    for (const t of reading.get(path) ?? []) {
      // a value printed resolved (a derivation folded to its colour, a scale step) has no `var()` of its source in the CSS, so the source stays out unless something else reads it (Q1034)
      // a structured token (a shadow) with some resolved fields has css "expression" as a whole: its resolved fields' sources are kept too, on purpose (over-keeps, the safe direction)
      if (t.form?.css !== "resolved") readsOf(t.value, next);
      for (const o of t.overrides) if ((o.form ?? t.form)?.css !== "resolved") readsOf(o.value, next);
      if (t.form?.css !== "resolved") for (const r of t.reads ?? []) next.add(r.path);
    }
    for (const p of next)
      if (!used.has(p)) {
        used.add(p);
        queue.push(p);
      }
  }
  return used;
}

/** A keep entry as a test over token paths: a dotted path, or a glob where `*` is one segment and `**` any depth. */
export function keepMatcher(entry: string): (path: string) => boolean {
  const re = new RegExp(`^${entry.split(/(\*\*|\*)/).map((p) => (p === "**" ? ".*" : p === "*" ? "[^.]*" : p.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))).join("")}$`);
  return (path) => re.test(path);
}

/** The paths of `tokens` that any of the keep entries matches, and the entries that match none. */
export function keptBy(entries: readonly string[], tokens: readonly string[]): { kept: Set<string>; unmatched: string[] } {
  const kept = new Set<string>();
  const unmatched: string[] = [];
  for (const e of entries) {
    const test = keepMatcher(e);
    const hits = tokens.filter(test);
    if (hits.length === 0) unmatched.push(e);
    for (const h of hits) kept.add(h);
  }
  return { kept, unmatched };
}
