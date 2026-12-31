// `retheme.apply`, as the source text the derivations module prints after `retheme` (ADR 0003 decision 9, ADR 0006 decision 4; M1.T4.S10 part 2). Plain JS, no `${` and no backtick; like `retheme` it reads the module's own `data`.
// Like `retheme-source.ts` it has two forms (`formOf`): a theme with no brand of its own sheet prints the plain one.
import { formOf } from "./retheme-source.js";

const TEXT = String.raw`/**
 * Writes retheme(seeds) into a constructable stylesheet the page adopts: a document is S = :root, an element (attached to the page) is marked data-<prefix>-retheme="<n>" and is S. Returns the function that removes the sheet and the mark; a second apply on
 * one target replaces the first (the CSS is computed first, so a seed that throws leaves the first in place). Document sheets stay before element sheets. Warns (development only, once per seed) for a seed outside sRGB, and, in a theme without brands,
 * once for an applied element inside another (the inner one reads the outer one's mode copies, ADR 0003 decision 9; with brands the sheets stand in document order).
 * options.brand: the sheet for that brand (retheme's option); on one target, a sheet per brand and one without are kept side by side, each replaced only by its own kind.
 */
retheme.apply = function (target, seeds, options) {
  if (typeof document === "undefined") throw new Error("retheme.apply needs a document; on a server, write retheme(seeds).css into the page");
  const isDoc = target === document || target === document.documentElement;
  if (!isDoc && !(target.nodeType === 1 && target.isConnected)) throw new Error("retheme.apply takes document or an element attached to the page");
  const w = (retheme.w = retheme.w || { n: 0, on: new WeakMap() });
  //#plain
  const warn = (key, text) => {
    if (!w[key] && typeof process !== "undefined" && process.env.NODE_ENV !== "production") {
      w[key] = 1;
      console.warn("retheme: " + text);
    }
  };
  //#end
  const attr = "data-" + data.prefix + "-retheme";
  const brand = options?.brand;
  //#plain
  const mark = String(++w.n);
  //#end
  //#brands
  const key = isDoc ? document : target;
  const kinds = w.on.get(key) || new Map();
  // the sheets of one element share its mark: only the last one to go takes it away
  const mark = (kinds.size && target.getAttribute?.(attr)) || String(++w.n);
  //#end
  //#plain
  if (!isDoc && target.parentElement?.closest("[" + attr + "]")) warn(" nested", "an element inside another one reads its mode copies");
  //#end
  const sheet = new CSSStyleSheet();
  //#plain
  sheet.replaceSync(retheme(seeds, { selector: isDoc ? ":root" : "[" + attr + '="' + mark + '"]', brand, warn: (path) => warn(path, path + " is outside sRGB: its chroma is lowered") }).css);
  //#end
  //#brands
  const warn = (path) => {
    if (!w[path] && typeof process !== "undefined" && process.env.NODE_ENV !== "production") {
      w[path] = 1;
      console.warn("retheme: " + path + " is outside sRGB: its chroma is lowered");
    }
  };
  // one layer for the sheets of an element, with a brand and without: their order, below, decides
  sheet.replaceSync(retheme(seeds, { selector: isDoc ? ":root" : "[" + attr + '="' + mark + '"]', brand, warn }).css.replaceAll(data.layer + ".part-brand", data.layer + ".part"));
  //#end
  //#plain
  const key = isDoc ? document : target;
  w.on.get(key)?.();
  //#end
  //#brands
  kinds.get(brand)?.();
  //#end
  const root = isDoc ? document : target.getRootNode();
  const list = [...root.adoptedStyleSheets];
  //#plain
  const at = isDoc ? list.findIndex((x) => x.el) : -1;
  sheet.el = !isDoc;
  list.splice(at < 0 ? list.length : at, 0, sheet);
  root.adoptedStyleSheets = list;
  if (!isDoc) target.setAttribute(attr, mark);
  //#end
  //#brands
  // the layers of the css order the kinds of sheets; in a layer the sheets of elements stand in document order, so an element inside another one wins, and a target's sheet for a brand comes after the one without (sorted again at every call: a target may have moved)
  if (!isDoc) target.setAttribute(attr, (sheet.el = mark));
  if (brand) list.push(sheet);
  else list.unshift(sheet);
  const marks = [...root.querySelectorAll("[" + attr + "]")].map((x) => x.getAttribute(attr));
  const sorted = list.filter((x) => x.el).sort((x, y) => marks.indexOf(x.el) - marks.indexOf(y.el));
  root.adoptedStyleSheets = list.map((x) => (x.el ? sorted.shift() : x));
  //#end
  //#plain
  sheet.on = 1;
  //#end
  const remove = () => {
    //#plain
    if (!sheet.on) return;
    sheet.on = 0;
    //#end
    //#brands
    if (kinds.get(brand) !== remove) return;
    kinds.delete(brand);
    //#end
    root.adoptedStyleSheets = root.adoptedStyleSheets.filter((x) => x !== sheet);
    //#plain
    if (!isDoc) target.removeAttribute(attr);
    //#end
    //#brands
    if (!kinds.size) target.removeAttribute?.(attr);
    //#end
  };
  //#plain
  w.on.set(key, remove);
  //#end
  //#brands
  w.on.set(key, kinds.set(brand, remove));
  //#end
  return remove;
};`;
/** The text a theme without brands in its sheet prints. */
export const RETHEME_APPLY_SOURCE = formOf(TEXT, false);
/** The text a theme with brands prints. */
export const RETHEME_APPLY_BRANDS_SOURCE = formOf(TEXT, true);
