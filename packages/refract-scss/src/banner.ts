// The instance option `banner` in Sass. A `/* */` comment reaches the compiled CSS, so only the theme entry gets one; the other files get `//` lines, which compile to nothing.

/** The banner as a comment of the compiled CSS (as written when it already is one), or "". Sass evaluates `#{…}` inside such a comment, so the pair is broken. */
export function loudBanner(banner: string | undefined): string {
  const t = banner?.trim() ?? "";
  if (t === "") return "";
  const written = t.startsWith("/*") && t.indexOf("*/", 2) === t.length - 2;
  const comment = written ? t : `/* ${t.replace(/\*\//g, "* /")} */`;
  return `${comment.replace(/#\{/g, "# {")}\n`;
}

/** The banner as `//` lines, or "". */
export function silentBanner(banner: string | undefined): string {
  const t = banner?.trim() ?? "";
  return t === "" ? "" : t.split(/\r\n|[\n\r\f]/).map((line) => `// ${line}\n`).join("");
}
