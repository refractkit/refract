// The call-site pattern table (step 222, Q1232; 223b adds the scan that reads app code with it): a 0.1 runtime API an app calls, the text that finds it, and what replaces it in 0.2. A row is data, so the scan and the
// report read the same words. The 0.2 names are the examples' (`brands/08-brands-at-runtime.ts`): `retheme.apply(document, seeds)` puts a partial theme's seeds on the page, `retheme(seeds, { selector })` gives the
// scope of a section as `{ css, vars }`, and a brand known at build time is a child theme (`extends`), not a runtime call. `retheme` takes seeds (a literal token, a pair, a generator parameter): a token that reads another
// (`colors.accent: ref("colors.brand.700")`) is no seed and it rejects it.
export interface CallSiteRow {
  /** The row's id: the 0.1 API and the form of its call. */
  id: string;
  /** What 0.1 called. */
  was: string;
  /** Finds the call in source text (one line of code; the scan is 223b's). */
  pattern: RegExp;
  /** What replaces it. */
  now: string;
  /** What the author does. */
  fix: string;
}

/** 0.1's `theme.override(partial)` (a receiver named `theme` or `<name>Theme`: another object's `override` is not matched, and a theme held under another name is missed)  and `theme.override(partial, { scope })` (`core/extendTheme.ts`'s merge at run time). */
export const CALL_SITE_ROWS: readonly CallSiteRow[] = [
  {
    id: "override-scope",
    was: "theme.override(partial, { scope })",
    pattern: /\b(?:[A-Za-z_$][\w$]*\.)*(?:theme|[A-Za-z_$][\w$]*Theme)\.override\s*\(/,
    now: 'retheme(seeds, { selector: "<scope>" }) from "@refractkit/derivations": a runtime scope, { css, vars }, for a section of the page (retheme.apply(element, seeds) applies it to an element); 0.1\'s override returned a theme object (SSR, styled-components), which retheme does not replace: a server render or a styled-components ThemeProvider takes a child theme built beforehand',
    fix: "write the partial as seeds (literal tokens, a pair, a generator parameter); a brand known at build time is a child theme (extends) with a themes entry; a partial that patches recipes is a child theme file (refract migrate child.ts --parent <migrated parent>)",
  },
  {
    id: "override",
    was: "theme.override(partial)",
    pattern: /\b(?:[A-Za-z_$][\w$]*\.)*(?:theme|[A-Za-z_$][\w$]*Theme)\.override\s*\(/,
    now: "retheme.apply(document, seeds) from \"@refractkit/derivations\": the changed tokens and every token that follows from them, under :root; 0.1's override returned a theme object (SSR, styled-components), which retheme.apply does not replace: a server render or a styled-components ThemeProvider takes a child theme built beforehand",
    fix: "write the partial as seeds (literal tokens, a pair, a generator parameter): retheme rejects a token that reads another, and the error names extends; a brand known at build time is a child theme (extends); a partial that patches recipes is a child theme file (refract migrate child.ts --parent <migrated parent>)",
  },
];

/** The text of the arguments of the call whose `(` is at `open`: up to its matching `)` (strings and comments are not told apart: a bracket in a string of a theme partial is rare). */
function argsAt(text: string, open: number): string {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return text.slice(open + 1, i);
  }
  return text.slice(open + 1);
}
/** Whether the arguments end in an options object with a `scope` key (the second argument, any layout over lines). */
function hasScope(args: string): boolean {
  let depth = 0;
  for (let i = 0; i < args.length; i++) {
    const c = args[i];
    if (c === "{" || c === "(" || c === "[") depth++;
    else if (c === "}" || c === ")" || c === "]") depth--;
    else if (c === "," && depth === 0 && /^\s*\{[^]*\bscope\s*:/.test(args.slice(i + 1))) return true;
  }
  return false;
}
/** The row of every `.override(` call in a text (one or several lines): a call with a `{ scope }` is the scope row and never the plain one. */
export function callSitesIn(text: string): CallSiteRow[] {
  const out: CallSiteRow[] = [];
  for (const m of text.matchAll(/\b(?:[A-Za-z_$][\w$]*\.)*(?:theme|[A-Za-z_$][\w$]*Theme)\.override\s*\(/g)) {
    const open = m.index! + m[0].length - 1;
    out.push(CALL_SITE_ROWS[hasScope(argsAt(text, open)) ? 0 : 1]!);
  }
  return out;
}
