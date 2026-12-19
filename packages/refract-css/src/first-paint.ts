// First paint (R-OUT-9, Q440, ADR 0003 decision 9): the two ways the theme attribute gets onto the page before the first frame. With NO attribute the sheet already follows the OS (the mode's `bind`, no script), so
// "system" is the absent attribute and neither form is needed for it; these two forms are for a visitor's own choice.
//   1. the inline script: in <head>, before the stylesheet's first use, sets `data-<prefix>-<mode>` from the stored choice (it never reads matchMedia: the binding in the sheet is what follows the OS);
//   2. the server form: the attribute written into the HTML the server sends (the choice read from a cookie).
// Both are plain strings the page owner copies; this module prints nothing into theme.css.
import { modeAttributeName } from "@theme-registry/refract/adapter";

export interface FirstPaintOptions {
  /** The theme's prefix (`df` gives `data-df-theme`); `""` prints unprefixed. */
  prefix?: string;
  /** The mode the visitor chooses: `theme` by default. */
  mode?: string;
  /** The values the attribute may take, as the manifest lists them (`["light", "dark"]`): a stored value outside it is ignored, so it can never write a value the registry does not declare. */
  values: readonly string[];
  /** The storage key the choice is kept under; `<prefix>-<mode>` by default (`df-theme`), `refract-<mode>` with an empty prefix. */
  storageKey?: string;
  /** A CSP nonce for the script tag (`scriptTag` carries `nonce="…"`); none by default. */
  nonce?: string;
}

export interface FirstPaint {
  /** The attribute name, `data-df-theme`. */
  attribute: string;
  /** The inline script's source, with no `<script>` tags: put it in `<head>` before the stylesheet. */
  script: string;
  /** The same, as the tag to paste. */
  scriptTag: string;
  /** The server form: the attribute text for the root element of a response (`data-df-theme="dark"`), HTML-escaped; `undefined` (system) gives an empty string. */
  serverAttribute(value: string | undefined): string;
}

export function firstPaint(o: FirstPaintOptions): FirstPaint {
  const prefix = o.prefix ?? "";
  const mode = o.mode ?? "theme";
  const attribute = modeAttributeName(mode, { prefix });
  const key = o.storageKey ?? `${prefix === "" ? "refract" : prefix}-${mode}`;
  const html = (t: string): string => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  // `<` is written \u003c: nothing in the script can close the tag or open a comment (`</script>`, `<!--`)
  const script = `(function(){try{var v=localStorage.getItem(${JSON.stringify(key)});if(${JSON.stringify(o.values)}.indexOf(v)>-1)document.documentElement.setAttribute(${JSON.stringify(attribute)},v)}catch(e){}})()`.replace(/</g, "\\u003c");
  return {
    attribute,
    script,
    scriptTag: `<script${o.nonce === undefined ? "" : ` nonce="${html(o.nonce)}"`}>${script}</script>`,
    serverAttribute: (value) => {
      if (value === undefined) return "";
      if (!o.values.includes(value)) throw new Error(`firstPaint: ${JSON.stringify(value)} is not a value of the ${mode} mode (${o.values.join(", ")})`);
      return `${attribute}="${html(value)}"`; // the value is one the mode declares; it is HTML-escaped all the same
    },
  };
}
