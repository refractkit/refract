// `retheme`, as the source text the derivations module prints (ADR 0003 decision 9, ADR 0006 decision 4, ADR 0008 decision 6; M1.T4.S10 part 1). One text, two users: the CSS adapter prints it into `derivations.js` (which imports nothing), and the tests load
// that printed module and run it, so what is tested is what ships (the same pattern as `FunctionSpec.source`: the build evaluates the text it prints). It is plain JS with no `${` and no backtick, so it sits in a template literal as it is.
//
// What it reads: the module's own `data` and `functions` (the table the printer writes just above it: every function the module holds, by name; `normalize` and `parseColour` among them when the theme has a colour seed). What it does not do:
// `sets` copies (not yet: a follow-up after M1.T5.S7, context.md; `modes.<mode>.sets` in the derivations data is their input) and islands (build-time, ADR 0003 decision 7: they are in `refract.scopes.d1`, after the layer `retheme` writes into, so an island keeps what it re-declares). `retheme.apply` is `retheme-apply-source.ts`.
//
// Two forms of the one text: a theme with no brand of its own sheet prints the plain form, which only refuses the `brand` option, so it carries no byte for the feature. The lines between `//#brands` and `//#end` are for a theme with brands,
// those between `//#plain` and `//#end` for one without. `scripts/gen-printed-min.mjs` cuts the text the same way.
/** The text as a theme with brands (`true`) or without (`false`) prints it. */
export const formOf = (text: string, brands: boolean): string => text.replace(/^[ \t]*\/\/#(brands|plain)\n([\s\S]*?)^[ \t]*\/\/#end\n/gm, (_, kind: string, lines: string) => ((kind === "brands") === brands ? lines : ""));

const TEXT = String.raw`/**
 * Re-declares the theme's seeds at runtime (ADR 0003 decision 9): seeds is a partial raw theme with a child theme's paths; the result is { css, vars }. css is complete: one rule for the selector (the theme root by default) with the changed tokens and
 * everything that follows from them, then their mode blocks; vars is the subset a page can set inline (live seeds no mode table re-declares).
 * options.brand: the rules hold on an element with that brand's attribute and below it, and every token reads what a build gives with the same seeds written in the brand.
 */
//#plain
function retheme(seeds, options) {
//#end
//#brands
function retheme(seeds, options, page) {
//#end
  const fail = (message) => {
    throw new Error("retheme: " + message);
  };
  const sel = String(options?.selector ?? ":root");
  if (/[;{}<\n\r]/.test(sel)) fail("the selector " + JSON.stringify(sel) + " cannot hold ; { } < or a line break");
  // a selector list would put the rule's variables and the mode copies' selectors out of step: one selector, or :is(a, b)
  let depth = 0;
  for (const ch of sel) {
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    else if (ch === "," && depth === 0) fail("the selector " + JSON.stringify(sel) + " is a list: use :is(a, b)");
  }
  const MODES = data.modes;
  // the parser answers a colour or a refusal ({ no: code }): a refusal is no colour here, the error says what to write
  const colourOf = (text) => {
    const c = parseColour(text);
    return c.no === undefined ? c : undefined;
  };
  const brand = options?.brand;
  //#brands
  const brands = data.brands;
  //#end
  // a brand with no block in the sheet: an island (its layer comes after this rule's, so its own values would win) or a name the theme does not have
  //#plain
  const none = brand !== undefined;
  const named = "none";
  //#end
  //#brands
  const none = brand !== undefined && !Object.hasOwn(brands, brand);
  const named = Object.keys(brands).join(", ");
  //#end
  //#brands
  if (brand === "default") fail('"default" is the theme itself: leave brand out');
  //#end
  if (none) fail('"' + brand + (Object.hasOwn(data.scopes, brand) ? '" is an island: change it in the theme and build, or use selector' : '" is not a brand of this theme, which has ' + named));
  //#plain
  const T = data.tokens;
  const R = data.resolved;
  const SC = data.scales;
  const SD = data.seeds;
  const LADDERS = data.ladders;
  //#end
  //#brands
  // the brand's view of the data: the theme's, with what the brand changes laid over it (an entry of the brand replaces the theme's; null: the theme derives the colour, the brand does not)
  const own = brands[brand] || {};
  const T = { ...data.tokens };
  for (const p in own.tokens) T[p] = { ...T[p], seed: undefined, scale: undefined, vary: undefined, cells: undefined, ...own.tokens[p] };
  const R = { ...data.resolved, ...own.resolved };
  for (const p in R) if (R[p] === null) delete R[p];
  const SC = { ...data.scales, ...own.scales };
  const SD = { ...data.seeds, ...own.seeds };
  const LADDERS = { ...data.ladders, ...own.ladders };
  //#end
  const NAMED = { "minor-second": 1.067, "major-second": 1.125, "minor-third": 1.2, "major-third": 1.25, "perfect-fourth": 1.333, "augmented-fourth": 1.414, "perfect-fifth": 1.5, golden: 1.618 };
  const EXTENDS = "use a child theme (extends)";
  const digits = (n) => {
    const s = String(n);
    if (!/e/i.test(s)) return s;
    return n.toFixed(20).replace(/\.?0+$/, "");
  };
  const round = (n, places) => Math.round(n * Math.pow(10, places)) / Math.pow(10, places) || 0;
  const rootPx = data.rootSize;

  // ---- the seeds: which token each is, and what the caller wrote -----------------------------------------------------------------
  const tokenOfSeed = {};
  for (const p in T) if (T[p].seed !== undefined) tokenOfSeed[T[p].seed] = p;
  for (const k in SD) if (tokenOfSeed[k] === undefined && SD[k].token !== null) tokenOfSeed[k] = SD[k].token;
  // a live scale's ratio is a token of its own (the scale's path and .ratio), which carries no seed path in the data
  for (const s in SC) if (SC[s].ratio !== undefined && T[s + ".ratio"] !== undefined) tokenOfSeed[SC[s].ratio] = s + ".ratio";
  const isColour = (k) => SD[k].unit === undefined && typeof SD[k].value === "string";
  const hasModes = (k) => tokenOfSeed[k] !== undefined && T[tokenOfSeed[k]].dep.length > 0;
  // the mode a seed's token varies by (its mode declarations), and what the two sides of a pair are named
  const modeNameOf = (k) => T[tokenOfSeed[k]].dep[0];
  const modeOf = (k) => MODES[modeNameOf(k)];
  const sideNames = (k) => {
    const m = modeOf(k);
    return m.default + ", " + m.values.filter((v) => v !== m.default).join(", ");
  };
  const nearPaths = (p) => {
    const have = Object.keys(SD).map((k) => k.replace(/\.(base|ratio)$/, ""));
    const near = have.filter((q) => q.includes(p) || p.includes(q) || q.split(".").pop() === p.split(".").pop()).slice(0, 3);
    return near.length ? " (did you mean " + near.join(", ") + "?)" : "";
  };
  const flat = [];
  const walk = (v, p) => {
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      if (Object.hasOwn(SD, p)) fail('"' + p + '" takes one value, not a structure: ' + EXTENDS);
      for (const k of Object.keys(v)) {
        if (k.includes(".")) fail('"' + k + '" is a dotted key: nest it as the raw theme does');
        walk(v[k], p === "" ? k : p + "." + k);
      }
    } else flat.push([p, v]);
  };
  if (seeds !== undefined && seeds !== null) walk(seeds, "");

  const moved = {};
  for (const entry of flat) {
    const p = entry[0];
    const v = entry[1];
    //#plain
    const k = [p, p + ".base", p + ".ratio"].find((x) => Object.hasOwn(SD, x));
    //#end
    //#brands
    const keyIn = (list) => [p, p + ".base", p + ".ratio"].find((x) => Object.hasOwn(list || {}, x));
    const k = keyIn(SD);
    if (k === undefined) {
      const only = Object.keys(brands).filter((b) => keyIn(brands[b].seeds));
      if (only.length) fail('"' + p + '" is a seed only in a brand: pass brand: "' + only.join('" or "') + '"');
    }
    const q = tokenOfSeed[k];
    if (brand) {
      // a page's call: the seeds the brand writes itself keep the brand's values
      if (page && (own.seeds?.[k] || own.tokens?.[q])) continue;
      // the brand points this token at another: the call gives it a value again, over the theme's own entry
      if (q !== undefined && T[q].seed === undefined && T[q].scale === undefined) {
        T[q] = data.tokens[q];
        delete R[q];
      }
    }
    //#end
    if (k === undefined) fail('"' + p + '" is not a seed of this theme' + nearPaths(p) + ': only a literal token or a scale\'s base or ratio moves at runtime: ' + EXTENDS);
    const pair = Array.isArray(v) ? v : undefined;
    if (pair !== undefined) {
      if (!hasModes(k)) fail('"' + p + '" has one value here, not a pair: ' + EXTENDS);
      if (pair.length !== 2) fail('"' + p + '" takes a pair of two values, [' + sideNames(k) + ']');
      if (modeOf(k).values.length !== 2) fail('"' + p + '" varies by ' + modeOf(k).values.length + " values, not two: " + EXTENDS);
    }
    const one = (x) => {
      if (isColour(k)) {
        const c = typeof x === "string" ? colourOf(x) : undefined;
        if (c === undefined) {
          const t = String(x).trim();
          const hint = /^[0-9a-f]{3,8}$/i.test(t) ? ': write "#' + t + '"' : /^[a-z]+$|^(?:rgb|hsl)a?\(/i.test(t) && t.toLowerCase() !== "transparent" ? ": rgb(), hsl() and colour names are not read here" : "";
          fail('"' + p + '" takes a colour as hex or oklch(), not ' + JSON.stringify(x) + hint);
        }
        const n = normalize(c, true);
        if (options?.warn && Math.abs(n.c - c.c) > 0.001) options.warn(p);
        return n;
      }
      if (SD[k].px !== undefined) {
        const m = typeof x === "string" ? /^\s*(-?(?:\d+\.?\d*|\.\d+))\s*(px|rem)?\s*$/.exec(x) : null;
        const px = typeof x === "number" ? x : m !== null ? Number(m[1]) * (m[2] === "rem" ? rootPx : 1) : NaN;
        if (!(px > 0)) fail('"' + p + '" takes a length above 0: write a number of px (18) or "18px", not ' + JSON.stringify(x));
        return px;
      }
      if (typeof SD[k].value === "number") {
        const n = typeof x === "number" ? x : typeof x === "string" && x.trim() !== "" ? Number(x.replace(/ms\s*$/, "")) : NaN;
        if (!Number.isFinite(n)) {
          if (typeof x === "string" && Object.hasOwn(NAMED, x)) fail('"' + p + '" takes the ratio as a number, not the name "' + x + '": write ' + NAMED[x]);
          fail('"' + p + '" takes a number, not ' + JSON.stringify(x));
        }
        if (k.endsWith(".ratio") && n <= 1) fail('"' + p + '" takes a ratio above 1');
        return n;
      }
      if (typeof x !== "string") fail('"' + p + '" takes text, not ' + JSON.stringify(x));
      if (/[;{}<\n\r]/.test(x)) fail('"' + p + '" cannot hold ; { } < or a line break: ' + JSON.stringify(x));
      return x;
    };
    // a pair is [the mode's default value, its other value]; one value replaces both sides, as a child theme does (Q841)
    moved[k] = pair !== undefined ? { light: one(pair[0]), dark: one(pair[1]) } : { light: one(v), dark: hasModes(k) ? one(v) : undefined };
  }
  //#plain
  if (!Object.keys(moved).length) return { css: "", vars: {} };
  //#end
  //#brands
  if (!page && !Object.keys(moved).length) return { css: "", vars: {} };
  //#end

  // ---- what changes: the tokens of the moved seeds, the steps of their scales, and everything that reads them ------------------
  const readers = {};
  const reads = (from, to) => (readers[from] ||= []).push(to);
  const depsOf = (p) => {
    const r = R[p];
    if (typeof r.pin === "string") return []; // pinned to a plain colour: it stays
    const list = [r.source];
    for (const c of r.cells) if (c.scope === undefined) list.push(...c.chain);
    for (const s of r.steps || [r]) if (s.fn === "contrast" && Array.isArray(s.args[0])) list.push(...s.args[0], ...(s.args[2] || []));
    return list;
  };
  for (const p in T) for (const d of T[p].decls) if (d.scope === undefined && d.refs !== undefined) for (const r of d.refs) reads(r, p);
  for (const p in R) for (const dep of depsOf(p)) reads(dep, p);
  const changed = new Set();
  const queue = [];
  const touch = (p) => {
    if (T[p] !== undefined && !changed.has(p)) {
      changed.add(p);
      queue.push(p);
    }
  };
  for (const k in moved) if (tokenOfSeed[k] !== undefined) touch(tokenOfSeed[k]);
  for (const s in SC) if (moved[SC[s].base] !== undefined || moved[SC[s].ratio] !== undefined) for (const p in T) if (T[p].scale === s) touch(p);
  //#brands
  for (const p in page) touch(p);
  //#end
  while (queue.length) for (const q of readers[queue.shift()] || []) touch(q);

  // ---- values: a colour in one cell (the modes it is read under), from the moved seeds through the same functions the build runs ----
  const isSeed = (t) => t.form === "seed" && t.seed !== undefined;
  const modeDefault = (m) => MODES[m].default;
  const memo = {};
  const keyOf = (p, cm) => p + JSON.stringify(Object.entries(cm).sort());
  // which side of a pair a cell reads: the mode's default value is the first, any other the second (Q843: the mode's own values, not a name)
  const inCell = (m, cm) => cm[m] ?? modeDefault(m);
  const sideOf = (p, cm) => {
    const m = modeNameOf(T[p].seed);
    return inCell(m, cm) === modeDefault(m) ? "light" : "dark";
  };
  const cellFor = (r, cm) => {
    const own = r.cells.filter((c) => c.scope === undefined);
    for (const c of own) if (c.modes !== undefined && Object.keys(c.modes).every((m) => inCell(m, cm) === c.modes[m])) return c;
    return own.find((c) => c.modes === undefined) || own[0];
  };
  // the colour a cell of a derived colour starts from, in the modes the cell holds for
  //#plain
  const sourceOf = (cell) => colourAt(cell.chain.at(-1), cell.modes || {});
  //#end
  //#brands
  // in a brand a call may give a value to a token the brand points at another, so the chain ends there and the combination asked for is the one to read
  const sourceOf = (cell, cm) => colourAt(cell.chain.find((q) => moved[T[q].seed]) || cell.chain.at(-1), cm);
  //#end
  // a table step takes the curve's lightness for its cell's seed, as the build does (Q839)
  const curveAt = (r, src) => functions.ladderLightness(r.label, LADDERS[r.source].anchor, src.l * 100, LADDERS[r.source].row === "neutral");
  const colourAt = (p, cm) => {
    const key = keyOf(p, cm);
    if (memo[key] === undefined) memo[key] = colourIn(p, cm);
    return memo[key];
  };
  // the colour of a printed text: a plain reference is the colour of the token it names
  const read = (text, cm) => {
    const q = /^var\((--[^,()]+)\)$/.exec(text);
    const c = q ? colourAt(Object.keys(T).find((p) => T[p].variable === q[1]), cm) : colourOf(text);
    if (c === undefined) fail("cannot read the colour " + text);
    return c;
  };
  const colourIn = (p, cm) => {
    const t = T[p];
    if (isSeed(t)) {
      const m = moved[t.seed];
      return m !== undefined ? (m.dark !== undefined && sideOf(p, cm) === "dark" ? m.dark : m.light) : read(textAt(t, cm), cm);
    }
    if (R[p] !== undefined) {
      const r = R[p];
      const cell = cellFor(r, cm);
      //#plain
      if (!changed.has(p)) return read(cell.value);
      //#end
      //#brands
      // a brand's data holds no derived value (it follows from the brand's seeds), but for a step nothing can compute
      if (typeof r.pin === "string" || !changed.has(p) && (!brand || (r.steps || [r]).some((s) => (s.args || []).includes(null)))) return read(cell.value);
      //#end
      //#plain
      const cmc = cell.modes || {};
      //#end
      //#brands
      const cmc = cm;
      //#end
      const src = sourceOf(cell, cm);
      if (r.fn === "ladder") {
        if (r.anchor === true) return normalize(src, true);
        // a linear or pinned step has a lightness of its own
        return normalize(functions.ladder(src, r.l ?? curveAt(r, src), r.c, r.h));
      }
      const steps = r.steps || [r];
      let c = src;
      for (const s of steps) {
        if (s.args.some((a) => a === null)) fail(p + " has a " + s.fn + " step with a non-number argument: " + EXTENDS);
        if (s.fn === "contrast") {
          const list = s.args[0].map((q) => colourAt(q, cmc));
          c = list[functions.contrast([c, ...(s.args[2] || []).map((q) => colourAt(q, cmc))], list, s.args[1]).index];
        } else c = functions[s.fn](c, ...s.args);
      }
      return r.fn === "contrast" ? c : normalize(c);
    }
    return read(textAt(t, cm), cm);
  };
  const hueOf = (h) => {
    const r = round(h, 4);
    return r >= 360 ? round(r - 360, 4) : r < 0 ? round(r + 360, 4) : r;
  };
  const spell = (colour) => {
    const c = normalize(colour, true);
    const l = round(c.l, 4);
    const ch = l <= 0 || l >= 1 ? 0 : round(c.c, 4);
    const a = round(c.alpha, 4);
    return "oklch(" + l + " " + ch + " " + (ch === 0 ? 0 : hueOf(c.h)) + (a >= 1 ? "" : " / " + a) + ")";
  };
  const lengthText = (px, unit) => (unit === "rem" ? digits(round(px / rootPx, 4) || px / rootPx) + unit : digits(px) + (unit || ""));
  const sv = (k) => (SD[k].px ?? SD[k].value);
  // a seed's text in one cell: a pair on a moded length, number or text seed resolves its side per cell, as a colour does (Q852)
  const seedText = (k, p, cm) => {
    const m = moved[k];
    const v = m !== undefined ? (m.dark !== undefined && p !== undefined && sideOf(p, cm) === "dark" ? m.dark : m.light) : sv(k);
    return SD[k].px !== undefined || typeof SD[k].value === "number" ? lengthText(v, SD[k].unit) : String(v);
  };
  const cur = (k) => (moved[k] !== undefined ? moved[k].light : sv(k));
  const baseOf = (sc) => cur(sc.base);
  const stepText = (p) => {
    const s = T[p].scale;
    const sc = SC[s];
    const name = p.slice(s.length + 1);
    // a live scale's own tokens: the ratio, and the unitless px the rounded steps read
    if (name === "ratio") return digits(cur(sc.ratio));
    if (name === "px") return digits(baseOf(sc));
    const precision = sc.precision ?? 10;
    return lengthText(sc.curve === "modular" ? functions.modular(baseOf(sc), cur(sc.ratio), sc.steps[name], precision) : functions.multiples(baseOf(sc), sc.steps[name], precision), sc.unit);
  };
  const depOf = (t) => Object.keys(MODES).filter((m) => t.dep.includes(m));
  const toggleOf = (m, v) => MODES[m].toggles.find((t) => t[0] === v)[1];
  /** The leg of a toggle expression var(--t-a, X) var(--t-b, Y) that a toggle name opens: X, with the brackets balanced. */
  const leg = (text, name) => {
    const at = text.indexOf("var(" + name + ", ");
    if (at < 0) return text;
    const from = at + name.length + 6;
    let depth = 1;
    for (let i = from; i < text.length; i++) {
      if (text[i] === "(") depth++;
      else if (text[i] === ")" && --depth === 0) return text.slice(from, i);
    }
    return text;
  };
  /** A token's printed text in one combination of its modes: the declaration of the first mode, with the other modes' toggles resolved. */
  const textAt = (t, cm) => {
    const D = depOf(t);
    const list = t.decls.filter((d) => d.scope === undefined && d.bind !== true);
    let d = list.find((x) => x.mode === undefined);
    let first;
    for (const m of D) {
      const hit = list.find((x) => x.mode === m && x.modeValue === inCell(m, cm));
      if (hit !== undefined) {
        d = hit;
        first = m;
        break;
      }
    }
    let text = d.text ?? d.value;
    for (const m of D) if (m !== first) text = leg(text, toggleOf(m, inCell(m, cm)));
    return text;
  };
  //#brands
  // set for the last rule: the tokens' own values, as the sheet prints them
  let asTheme = false;
  //#end
  /** What a changed token holds in one full combination of the modes it depends on: an expression as printed (the browser recomputes it), a colour or a scale step recomputed here, a seed as written. */
  const valueAt = (p, cm) => {
    const t = T[p];
    //#brands
    if (asTheme) return textAt(data.tokens[p], cm);
    //#end
    if (t.form === "expression") return textAt(t, cm);
    // a step a scale pins in some cell has cells: the text there, or none where it follows the seed
    if (t.scale !== undefined) return (t.cells && cellFor(t, cm).v) || stepText(p);
    //#brands
    // a page's call reads a seed the brand writes itself: as printed (one length, number or text is in the seed's own entry)
    if (isSeed(t) && !moved[t.seed] && (isColour(t.seed) || t.dep.length)) return textAt(t, cm);
    //#end
    if (isSeed(t) && !isColour(t.seed)) return seedText(t.seed, p, cm);
    if (R[p] !== undefined) {
      // a live colour tree is printed as an expression the browser recomputes from the seed's variable: re-declared as printed; a table step's lightness depends on the seed's, so it is the one number written again
      const printed = textAt(t, cm);
      if (/^(?:oklch\(from |var\()/.test(printed)) {
        const r = R[p];
        if (r.fn !== "ladder" || r.l !== undefined || r.anchor === true) return printed;
        const lightness = digits(round(curveAt(r, sourceOf(cellFor(r, cm), cm)) * 100, 4)) + "%";
        const text = printed.replace(/^(oklch\(from \S+ )[\d.]+%/, "$1" + lightness);
        if (text === printed && !printed.includes(" " + lightness + " ")) fail(p + " has no lightness to move: " + EXTENDS);
        return text;
      }
    }
    if (R[p] !== undefined || (isSeed(t))) return spell(colourAt(p, cm));
    return textAt(t, cm);
  };
  /** The token over the modes in rest, the rest fixed in cm: a toggle expression in the registry's order (ADR 0003 decision 4), the plain value when every leg is the same (the island file's rule, Q840). */
  const toggled = (p, rest, cm) => {
    if (!rest.length) return valueAt(p, cm);
    const m = rest[0];
    const legs = MODES[m].toggles.map((t) => [t[1], toggled(p, rest.slice(1), Object.assign({}, cm, { [m]: t[0] }))]);
    return legs.every((l) => l[1] === legs[0][1]) ? legs[0][1] : legs.map((l) => "var(" + l[0] + ", " + l[1] + ")").join(" ");
  };

  // ---- the rules: S's own, over every mode its tokens depend on; then the copies of each mode value's block, descendants of S (ADR 0003 decision 9) ----
  const lines = [];
  //#brands
  // every line by its token and mode value: a page's call hands them to its calls for the brands, which write only what is another value there
  const texts = {};
  const put = (list, key, line) => {
    texts[key] = line;
    if (page?.[key] !== line) list.push(line);
  };
  //#end
  const copies = {};
  for (const p in T) {
    if (!changed.has(p) || T[p].off) continue; // a token the sheet left out (tokens: used) is worked out, never written
    const D = depOf(T[p]);
    //#plain
    lines.push(T[p].variable + ": " + toggled(p, D, {}) + ";");
    //#end
    //#brands
    put(lines, p, T[p].variable + ": " + toggled(p, D, {}) + ";");
    //#end
    // vary: the modes the value varies by that no printed declaration is for (the sheet leaves a token that cannot change at build time out of those blocks): written here too, so a block of the mode re-declares what it reads
    //#plain
    for (const m of D.concat(T[p].vary || [])) {
    //#end
    //#brands
    // in a brand also the modes the theme's value varies by: the theme's copies hold there
    for (const m of new Set(D.concat(T[p].vary || [], !brand ? [] : depOf(data.tokens[p])))) {
    //#end
      for (const v of MODES[m].values) {
        const line = T[p].variable + ": " + toggled(p, D.filter((x) => x !== m), { [m]: v }) + ";";
        //#plain
        ((copies[m] ||= {})[v] ||= []).push(line);
        //#end
        //#brands
        put(((copies[m] ||= {})[v] ||= []), p + "|" + m + "|" + v, line);
        //#end
      }
    }
  }
  const rule = (selector, lines) => "  " + selector + " {\n" + lines.map((l) => "    " + l).join("\n") + "\n  }";
  //#plain
  const inside = (s) => sel + " :where(" + s + ")";
  //#end
  //#brands
  const attr = data.brand.slice(8, data.brand.indexOf("="));
  // a brand's configured selector counts where the element has no brand attribute (the attribute wins, as in the sheet)
  const classOf = (b) => (brands[b].selector ? ", " + brands[b].selector + ":where(:not(" + attr + "]))" : "");
  // the end of a list of selectors that holds the brands' own, but for one brand's; and the default brand
  const classes = (not) => Object.keys(brands).map((b) => (b === not ? "" : classOf(b))).join("");
  const main = data.brand.slice(8, -1);
  const below = sel === ":root" ? "" : ":where(" + sel + " *)";
  let home = sel;
  let inside = (s) => sel + " :where(" + s + ")";
  let mine;
  let others;
  // the elements s whose nearest brand is the one a rule is for: under first and not under another brand inside it; then the same one level deeper (again, in another one in first)
  const near = (first, again, others, s) => {
    const other = first + " :is(" + others + ")";
    const end = (path) => s + ":where(:not(" + path + ", " + path + " *))";
    return first + " " + end(other) + ", :where(" + other + ") " + again + " " + end(other + " " + again + " :is(" + others + ")");
  };
  if (brand) {
    const self = attr + '="' + brand + '"]';
    mine = classOf(brand) ? ":is(" + self + classOf(brand) + ")" : self;
    others = attr + "]:not(" + self + ")" + classes(brand);
    if (page) mine += below;
    home = page || !below ? mine : mine + ":where(" + sel + ", " + sel + " *), " + near(mine, mine, others, ":where(" + sel + ")");
    inside = (s) => near(mine, mine, others, ":where(" + s + ")" + (page ? "" : below));
  }
  //#end
  const out = [];
  //#plain
  if (lines.length) out.push(rule(sel, lines));
  //#end
  //#brands
  // a page's call under a selector: what holds on the selector's element and below it outside other brands is stronger than a brand's sheet, what holds in the brands inside it is weaker
  const part = [];
  const start = below && !brand ? part : out;
  if (lines.length) start.push(rule(home, lines));
  //#end
  for (const m of Object.keys(MODES)) {
    const info = MODES[m];
    for (const v of [info.default, ...info.values.filter((x) => x !== info.default)]) {
      const block = copies[m]?.[v];
      //#plain
      if (block !== undefined) out.push(rule(inside(info.selectors.find((x) => x[0] === v)[1]), block));
      //#end
      //#brands
      if (block?.length) {
        const s = info.selectors.find((x) => x[0] === v)[1];
        out.push(rule(inside(s), block));
        if (start === part) part.push(rule(near(sel, main, attr + "]:not(" + main + ")" + classes(), ":where(" + s + ")"), block));
      }
      //#end
    }
  }
  //#brands
  let back = [];
  if (page) return out;
  if (brand) {
    // a brand nested in this one: its own block re-declares what a brand changes; the tokens only this call changes go back to the theme's values there, as the sheet prints them
    asTheme = true;
    for (const p in T) if (changed.has(p) && !T[p].off && !T[p].brand) back.push(T[p].variable + ": " + toggled(p, depOf(data.tokens[p]), {}) + ";");
    if (back.length) back = [rule(mine + " :where(" + others + ")" + below, back)];
  } else if (lines.length) {
    // an element with a brand starts from the theme's new values (one with the brand on the theme's root has other ones below it), and each brand then writes what is another value in it
    out.push(rule(sel + " :where(" + attr + "]" + classes() + ")", lines));
    if (below) part.push(rule(sel + " :where(" + main + ")", lines));
    for (const b in brands) out.push(...retheme(seeds, { selector: sel, brand: b }, texts));
  }
  //#end
  const vars = {};
  for (const k in moved) {
    const t = T[tokenOfSeed[k]];
    if (SD[k].live === true && t !== undefined && !t.off && !t.dep.length) vars[t.variable] = isColour(k) ? spell(moved[k].light) : seedText(k);
  }
  // a live length scale's base also moves the unitless px token its rounded steps read (Q842)
  for (const s in SC) {
    const px = T[s + ".px"];
    if (moved[SC[s].base] !== undefined && SD[SC[s].base].live === true && px !== undefined && !px.off) vars[px.variable] = digits(baseOf(SC[s]));
  }
  //#plain
  return { css: out.length ? "@layer " + data.layer + " {\n" + out.join("\n\n") + "\n}\n" : "", vars };
  //#end
  //#brands
  // a layer per kind of call, so the order of the sheets decides nothing: what a brand puts back, the page's, a selector's in the brands inside it, a brand's, then a selector's and a brand's under a selector
  const layers = ["back", "page", "inner", "brand", "part", "part-brand"].map((n) => data.layer + "." + n);
  const wrap = (name, list) => (list.length ? "@layer " + name + " {\n" + list.join("\n\n") + "\n}\n" : "");
  const body = wrap(layers[0], back) + wrap(layers[brand ? (below ? 5 : 3) : below ? 2 : 1], out) + wrap(layers[4], part);
  return { css: body && "@layer " + layers.join(", ") + ";\n" + body, vars };
  //#end
}`;
/** The text a theme without brands in its sheet prints. */
export const RETHEME_SOURCE = formOf(TEXT, false);
/** The text a theme with brands prints: `retheme(seeds, { brand })` too. */
export const RETHEME_BRANDS_SOURCE = formOf(TEXT, true);
