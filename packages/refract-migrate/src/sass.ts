// What a project on 0.1's SCSS writes in 0.2 (step 185, ADR 0009 decision 5): the lines that load the theme, and where Sass calculates with a variable. 0.1's variables were plain values; 0.2's are `var(--…)`, so
// a calculation takes `value()`. The folder is read from the project root, which is on Sass's load paths.

/** What the written theme's SCSS is loaded as: the namespace `refract init` suggests (the prefix) and the folder of the scss instance, from the project root. */
export interface SassNames {
  ns: string;
  base: string;
}
export const sassNames = (prefix: string, base = "refract"): SassNames => ({ ns: /^[A-Za-z_][\w-]*$/.test(prefix) ? prefix : "theme", base });
export const themeUse = (base: string): string => `@use "${base}/scss/theme";`;
export const apiUse = (s: SassNames, base = s.base): string => `@use "${base}/scss/api" as ${s.ns};`;
/** A theme name as a mixin argument: bare when Sass reads it as a string. */
export const sassArg = (name: string): string => (/^[A-Za-z_][\w-]*$/.test(name) ? name : JSON.stringify(name));

const CSS_MATH = /^(?:calc|clamp|var)$/;
const SASS_FN = /^(?:(?:color|math)\.[\w-]+|rgba?|hsla?|lighten|darken|saturate|desaturate|mix|transparentize|opacify|fade-in|fade-out|adjust-hue|adjust-color|scale-color|change-color|invert|percentage|unit|unitless|round|ceil|floor|abs|red|green|blue|alpha|opacity)$/;

/** Whether Sass itself calculates with (or compares, or queries on) the variable `name` somewhere on the line, where `var(--…)` can't stand. `calc()` and `clamp()` are the browser's, and take it. */
export function sassMaths(line: string, name: string): boolean {
  const code = line.replace(/(^|[^:])\/\/.*$/, "$1");
  const at = new RegExp(String.raw`(?:(?<![\w-])[A-Za-z_][\w-]*\.)?${name.replace(/\$/g, "\\$")}(?![\w-])`, "g");
  for (const m of code.matchAll(at)) {
    const before = code.slice(0, m.index).replace(/#\{\s*$/, "");
    const after = code.slice(m.index + m[0].length).replace(/^\s*\}/, "");
    const open: string[] = [];
    for (const t of before.matchAll(/([\w.-]*)\(|\)/g)) {
      if (t[0] === ")") open.pop();
      else open.push(t[1]!);
    }
    if (open.some((f) => CSS_MATH.test(f))) continue;
    if (open.some((f) => SASS_FN.test(f))) return true;
    if (/^\s*@(?:media|container|if|else\s+if|while|for)\b/.test(code)) return true;
    if (/(?:[*%]|\s\/)\s*$/.test(before) || /^\s*(?:\*|\/\s)/.test(after)) return true;
    if (/[\w)%]\s+[+-]\s+$/.test(before) || /^\s+[+-]\s+[\d$(]/.test(after)) return true;
    if (/(?:^|[\s:(,])-\(?$/.test(before)) return true;
  }
  return false;
}
