// The colour input parser (ADR 0002 "Colours are strings"): hex with 3, 4, 6 or 8 digits, `rgb()`/`rgba()`, `hsl()`/`hsla()` (modern and legacy comma forms,
// percentages, `none`, alpha), `oklch()` (lightness a number 0–1 or a percentage), the CSS named colours, `transparent` and `currentColor` (any case, a keyword
// that passes through). A colour parses to OKLCH without quantizing; a bad string gives a problem in the words of a message. Ported from 0.1's `colorInput.ts`,
// whose forms it keeps (0.1's results are the checks' oracle) and widens (hex 4/8, comma forms, percentages, units on hues).
import { nearest } from "../schema/nearest.js";
import type { KindProblem } from "../subsystem.js";
import type { ColourValue } from "./convert.js";
import { CSS_COLOR_KEYWORDS } from "./keywords.js";
import { PARSE_SOURCE } from "./parse-source.js";
import { hasOwn } from "../is-obj.js";

const CSS_WIDE = ["inherit", "initial", "unset", "revert", "revert-layer"];
const SYSTEM_COLOURS = [
  "canvas", "canvastext", "linktext", "visitedtext", "activetext", "buttonface", "buttontext", "buttonborder", "field", "fieldtext", "highlight", "highlighttext", "selecteditem",
  "selecteditemtext", "mark", "marktext", "graytext", "accentcolor", "accentcolortext",
];

/** What a string is: a colour, the `currentColor` keyword (it passes through every output as written), or a problem. */
export type ColourParse =
  | { readonly kind: "colour"; readonly colour: ColourValue }
  | { readonly kind: "keyword"; readonly keyword: "currentColor" }
  | { readonly kind: "problem"; readonly problem: KindProblem };

const FORMS = 'write a hex colour ("#0a5", "#00aa55", with or without alpha), rgb(), hsl() or oklch(), or a CSS colour name ("rebeccapurple")';
const bad = (problem: string, fix: string = FORMS): ColourParse => ({ kind: "problem", problem: { problem, fix } });

type Refusal = { no: string; a?: string | number; b?: string };
/** The text's parser: the colour, or why it refused (a code and the offending part). */
const run = new Function(`${PARSE_SOURCE}\nreturn parseColour;`)() as (text: string) => ColourValue | Refusal;

const WANT: Readonly<Record<string, string>> = {
  rgb: "rgb(r g b), rgb(r g b / a) or rgb(r, g, b, a)",
  hsl: "hsl(h s% l%), hsl(h s% l% / a) or hsl(h, s%, l%, a)",
  oklch: "oklch(L C H) or oklch(L C H / a), separated by spaces",
};
const HEX_DIGITS = "write 3, 4, 6 or 8 digits (#rgb, #rgba, #rrggbb, #rrggbbaa)";

/** The words of a refusal: the text said why (`reason.no`) and which part; this adds the message and the fix. */
function words(r: Refusal, text: string): ColourParse {
  switch (r.no) {
    case "empty": return bad("an empty string is not a colour");
    case "hexempty": return bad('"#" is not a hex colour: it has no digits', "write 3, 4, 6 or 8 digits after the # (#rgb, #rgba, #rrggbb, #rrggbbaa)");
    case "hexchar": return bad(`"${text}" is not a hex colour: it has a character that is not 0–9 or a–f`);
    case "hexlen": return bad(`"${text}" is not a hex colour: it has ${r.a} digits`, HEX_DIGITS);
    case "none": return bad(`"${text}" uses none in the comma form, where CSS does not take it`, "write the space-separated form (rgb(0 170 85 / 0.5)), or a number");
    case "args": return bad(`${r.a}() has the wrong arguments`, `write ${WANT[r.a as string]}`);
    case "chan": return bad(`"${text}" has a channel that is not a number or a percentage`, "write each channel as 0–255 or as a percentage");
    case "mixed": return bad(`"${text}" mixes numbers and percentages in the comma form`, "write all three channels as numbers, or all as percentages");
    case "alpha": return bad(`the alpha "${r.b}" in ${r.a}() is not a number or a percentage`, "write alpha as 0–1 (0.5) or a percentage (50%)");
    case "hue": return bad(`the hue "${r.b}" in ${r.a}() is not a number or an angle`, `write the hue as degrees (${r.a === "oklch" ? 295 : 210}, ${r.a === "oklch" ? 295 : 210}deg, 0.5turn)`);
    case "pct": return bad(`"${text}" has a saturation or lightness that is not a percentage`, "write saturation and lightness as percentages (hsl(210 50% 40%))");
    case "okl": return bad(`the lightness "${r.b}" in oklch() is not a number or a percentage`, "write lightness as 0–1 (0.62) or a percentage (62%)");
    case "okc": return bad(`the chroma "${r.b}" in oklch() is not a number or a percentage`, "write chroma as a number (0.12) or a percentage (30%)");
    case "okl1": return bad(`the lightness ${r.b} in oklch() is above 1: a number is 0–1`, `write ${r.a}% (or ${(r.a as number) / 100})`);
    case "fn": {
      if (r.a === "var") return bad(`"${text}" is a CSS variable, not a colour literal`, `read a token with ref("colors.name"), write { var: ${JSON.stringify(/^var\(\s*(--[^\s,)]+)/i.exec(text)?.[1] ?? "--name")} } to read that CSS variable, or write a colour (hex, rgb(), hsl(), oklch())`);
      if (["lab", "lch", "oklab", "hwb", "color", "color-mix", "light-dark"].includes(r.a as string)) return bad(`${r.a}() is not a colour syntax Refract reads`, FORMS);
      return bad(`"${text}" is not a colour: ${r.a}() is not a colour function`, FORMS);
    }
  }
  // a bare word: a CSS-wide keyword, a system colour, a hex without its #, a token path, a near-miss name, or nothing known
  const word = text.toLowerCase();
  if (CSS_WIDE.includes(word)) return bad(`"${text}" is a CSS-wide keyword, not a colour`, "write a colour, or currentColor to take the text colour");
  if (SYSTEM_COLOURS.includes(word)) return bad(`"${text}" is a CSS system colour: the browser and the user's settings pick its value, so Refract cannot map it`, `write a colour literal, or tokens\`${text}\` ({ join: ["${text}"] } in JSON) to print it as written`);
  if (/^(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(text)) return bad(`"${text}" is a hex colour without its #`, `write "#${text}"`);
  if (/^[a-z][\w-]*(?:\.[\w-]+)+$/i.test(text)) return bad(`"${text}" looks like a token path, not a colour`, `write ref("${text}") to read the token`);
  if (/^[a-z-]+$/i.test(text)) {
    const near = nearest(word, [...Object.keys(CSS_COLOR_KEYWORDS), "transparent", "currentcolor"]);
    return bad(`"${text}" is not a colour name${near ? ` (did you mean "${near}"?)` : ""}`, near ? `write "${near}", or ${FORMS}` : `${FORMS}; to read a token write ref("colors.${text}")`);
  }
  return bad(`"${text}" is not a colour`);
}

/** Parses a colour string. Whitespace around it is ignored; function names, hex digits and keywords take any case. The colour is the text's (the one parser); a name is looked up here (the table is core's, not printed); a refusal is worded from its reason. */
export function parseColour(input: string): ColourParse {
  const text = input.trim();
  const word = text.toLowerCase();
  if (word === "currentcolor") return { kind: "keyword", keyword: "currentColor" };
  const named = hasOwn(CSS_COLOR_KEYWORDS, word) ? CSS_COLOR_KEYWORDS[word] : undefined;
  const got = run(named ?? text);
  return "no" in got ? words(got, text) : { kind: "colour", colour: got };
}
