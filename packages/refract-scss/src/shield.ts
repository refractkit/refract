// The shield (ADR 0010 decision 4): CSS text written into a Sass file reaches the compiled CSS as it is written, never evaluated. Every place the CSS text goes has its function:
// `shield` for an ordinary declaration's value, `shieldText` for a custom property's value and for a selector, `shieldAtRule` for an at-rule (`@media`, `@container`, `@supports`).

const IMPORTANT = /\s*!\s*important\s*$/i;
/** A lone `var(--…)`: without a fallback, which Sass would evaluate. */
const LONE_VAR = /^var\(--[A-Za-z0-9_-]+\)$/;
/** A CSS-wide or plain keyword. */
const KEYWORD = /^-?[A-Za-z][A-Za-z-]*$/;
/** Words Sass reads as its own: `null` drops the declaration, the others are its operators and booleans. */
const SASS_WORDS: ReadonlySet<string> = new Set(["null", "true", "false", "not", "and", "or"]);
/** A number or length as Sass writes it back: no leading or trailing zero to drop, at most 10 decimals and 15 digits in all, no exponent. */
const PLAIN = /^(?!-0(?![.\d]))(?!(?:\D?\d){16})-?(?:0|[1-9]\d{0,14})(?:\.\d{0,9}[1-9])?(?:px|rem|em|ex|ch|lh|rlh|cm|mm|in|pt|pc|vw|vh|vmin|vmax|dvw|dvh|svw|svh|lvw|lvh|cqw|cqh|cqi|cqb|cqmin|cqmax|%|ms|s|deg|turn|fr)?$/;

/** A media query of words alone (`@media (hover: hover)`): nothing in it for Sass to read. */
const WORDS = /^@media \([a-z-]+(?:: [a-z-]+)?\)$/;

/** `#{"…"}` around the text: `"`, `\` and `#{` escaped; a line break, which a Sass string can't hold, is a space. */
function quoted(text: string): string {
  const inner = text
    .replace(/\\(?:\r\n|[\n\r\f])/g, "") // a line continuation inside a CSS string says nothing
    .replace(/\r\n|[\n\r\f]/g, " ")
    .replace(/[\\"]/g, "\\$&")
    .replace(/#\{/g, "\\#{");
  return `#{"${inner}"}`;
}

/** An ordinary declaration's value: `#{"…"}`, unless Sass writes it back as it is; a trailing `!important` stays outside. */
export function shield(value: string): string {
  const important = IMPORTANT.exec(value);
  const bare = (important === null ? value : value.slice(0, important.index)).trim();
  const safe = LONE_VAR.test(bare) || PLAIN.test(bare) || (KEYWORD.test(bare) && !SASS_WORDS.has(bare.toLowerCase()));
  return `${safe ? bare : quoted(bare)}${important === null ? "" : " !important"}`;
}

/**
 * A custom property's value or a selector (or a block of them): Sass evaluates nothing there but `#{`, so each becomes an interpolation that writes `#{` back.
 * An escaped `#` (`\#{`) keeps its backslash.
 */
export function shieldText(text: string): string {
  return text.replace(/(\\*)#\{/g, (_, slashes: string) => (slashes.length % 2 === 0 ? `${slashes}#{"#"}{` : `${slashes.slice(1)}#{"\\\\#"}{`));
}

/**
 * A whole at-rule (`@media (width >= 768px)`): its condition as one string (words alone stay as they are), so Sass neither does its maths, rounds its numbers nor misreads it. What it can't help: Dart Sass 1.50.0 reads
 * a media query again after interpolation and has no `not (…)` there.
 */
export function shieldAtRule(atRule: string): string {
  if (WORDS.test(atRule)) return atRule;
  const m = /^(@[\w-]+)\s+([\s\S]+)$/.exec(atRule);
  return m === null ? shieldText(atRule) : `${m[1]} ${quoted(m[2]!.trim())}`;
}
