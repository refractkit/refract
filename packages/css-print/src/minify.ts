// The instance option `banner` (ADR 0006 decision 2's table, R-IN-8; step 165). `minify` is not here: the printer writes its structure minified (`emit.ts`), it does not re-read its text.

/**
 * A banner as a comment: text that already is one (it starts with `/*` and the first `*` + `/` in it is its end) as written, anything else wrapped with a closing mark inside it broken; an empty banner is no
 * comment (the empty string).
 */
export function bannerComment(banner: string): string {
  const t = banner.trim();
  if (t === "") return "";
  const end = t.indexOf("*/", 2);
  return t.startsWith("/*") && end === t.length - 2 ? t : `/* ${t.replace(/\*\//g, "* /")} */`;
}
