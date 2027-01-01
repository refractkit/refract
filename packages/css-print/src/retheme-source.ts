// `retheme`, as the source text the derivations module prints (ADR 0003 decision 9, ADR 0006 decision 4, ADR 0008 decision 6; M1.T4.S10 part 1). One text, two users: the CSS adapter prints it into `derivations.js` (which imports nothing), and the tests load
// that printed module and run it, so what is tested is what ships (the same pattern as `FunctionSpec.source`: the build evaluates the text it prints). It is plain JS with no `${` and no backtick, so it sits in a template literal as it is.
//
// What it reads: the module's own `data` and `functions` (the table the printer writes just above it: every function the module holds, by name; `normalize` and `parseColour` among them when the theme has a colour seed). What it does not do:
// islands (build-time, ADR 0003 decision 7: they are in `refract.scopes.d1`, after the layer `retheme` writes into, so an island keeps what it re-declares). `retheme.apply` is `retheme-apply-source.ts`.
//
// Two forms of the one text: a theme with no brand of its own sheet prints the plain form, which only refuses the `brand` option, so it carries no byte for the feature. The lines between `//#brands` and `//#end` are for a theme with brands,
// those between `//#plain` and `//#end` for one without. `scripts/gen-printed-min.mjs` cuts the text the same way.
// The same for widths: `//#widths` is for a theme with a token that has a value per breakpoint (`at`), `//#flat` for one without; a line with two words is for a theme that is both.
/** The text as a theme with or without brands, and with or without width values, prints it. */
export const formOf = (text: string, brands: boolean, widths = false): string =>
  text.replace(/^[ \t]*\/\/#(?!end)([a-z ]+)\n([\s\S]*?)^[ \t]*\/\/#end\n/gm, (_, kind: string, lines: string) => (kind.split(" ").every((k) => ({ brands, plain: !brands, widths, flat: !widths })[k]) ? lines : ""));

const TEXT = String.raw`/**
 * Re-declares the theme's seeds at runtime (ADR 0003 decision 9): seeds is a partial raw theme with a child theme's paths; the result is { css, vars }. css is complete: one rule for the selector (the theme root by default) with the changed tokens and
 * everything that follows from them, then their mode blocks; vars is the subset a page can set inline (live seeds no mode table re-declares).
 * options.brand: the rules hold on an element with that brand's attribute and below it, and every token reads what a build gives with the same seeds written in the brand.
 */
//#widths
function retheme(seeds, options) {
  const nameOf = (line) => String(line).split(":")[0];
  // the data at the base and at each width: what a width changes is laid over the rest
  const views = [[, data], ...data.widths.map(([media, over]) => {
    const view = { ...data, base: data };
    for (const k in over) view[k] = { ...data[k], ...over[k] };
    return [media, view];
  })];
  // a token one width changes is written at every width: run until no width adds one
  const touched = {};
  const sizes = () => String(Object.values(touched).map((s) => s.size));
  let before, runs;
  do {
    touched.r = {}; // the ladders' anchors and rows, picked once in a run
    before = sizes();
    runs = views.map(([media, view]) => [media, rethemeAt(view, touched, seeds, options)]);
  } while (before !== sizes());
  const { vars } = runs[0][1];
  const was = {};
  //#end
  //#brands widths
  const seen = {};
  //#end
  //#widths
  const text = {};
  for (const [media, { lists }] of runs)
    for (const layer in lists) {
      // a variable with another value at this width is written again in every rule of the layer that has it, so their order is what it was
      const now = {};
      for (const [s, lines] of lists[layer]) for (const l of lines) now[layer + nameOf(l)] += s + l;
      const rules = [];
      for (const [s, lines] of lists[layer]) {
        //#end
        //#plain widths
        const own = lines.filter((l) => now[layer + nameOf(l)] !== was[layer + nameOf(l)]);
        //#end
        //#brands widths
        // a line in an array is the page's own, which a brand's rule leaves out unless it wrote another before
        const own = lines.filter((l) => {
          const k = layer + nameOf(l);
          return now[k] !== was[k] && (seen[s + k] ||= l.trim);
        });
        //#end
        //#widths
        if (own.length) rules.push(s + " {\n  " + own.join("\n  ") + "\n}");
        if (media) for (const l of own) delete vars[nameOf(l)];
      }
      Object.assign(was, now);
      if (rules.length) (text[layer] ||= []).push((media ? "@media " + media + " {\n" + rules.join("\n\n").replace(/^(?=.)/gm, "  ") + "\n}" : rules.join("\n\n")).replace(/^(?=.)/gm, "  "));
    }
  const css = Object.keys(text).map((layer) => "@layer " + layer + " {\n" + text[layer].join("\n\n") + "\n}\n").join("");
  //#end
  //#plain widths
  return { css, vars };
}
//#end
//#brands widths
  return { css: css && runs[0][1].first + css, vars };
}
//#end
//#plain flat
function retheme(seeds, options) {
//#end
//#brands flat
function retheme(seeds, options, page) {
//#end
//#plain widths
function rethemeAt(data, touched, seeds, options) {
//#end
//#brands widths
function rethemeAt(data, touched, seeds, options, page) {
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
  //#widths
  // a seed takes the values it takes at the base, whatever it holds at this width
  const base = data.base || data;
  //#end
  //#plain
  const T = data.tokens;
  const R = data.resolved;
  const SC = data.scales;
  //#end
  //#plain flat
  const SD = data.seeds;
  //#end
  //#plain widths
  const SD = base.seeds;
  //#end
  //#plain
  const LADDERS = data.ladders;
  //#end
  //#brands
  // the brand's view of the data: the theme's, with what the brand changes laid over it (an entry of the brand replaces the theme's; null: the theme derives the colour, the brand does not)
  const own = brands[brand] || {};
  const T = { ...data.tokens };
  //#end
  //#brands flat
  for (const p in own.tokens) T[p] = { ...T[p], seed: undefined, scale: undefined, vary: undefined, cells: undefined, ...own.tokens[p] };
  //#end
  //#brands widths
  for (const p in own.tokens) T[p] = { ...T[p], seed: undefined, scale: undefined, vary: undefined, cells: undefined, kept: undefined, ...own.tokens[p] };
  //#end
  //#brands
  const R = { ...data.resolved, ...own.resolved };
  for (const p in R) if (R[p] === null) delete R[p];
  const SC = { ...data.scales, ...own.scales };
  //#end
  //#brands flat
  const SD = { ...data.seeds, ...own.seeds };
  //#end
  //#brands widths
  const SD = { ...base.seeds, ...base.brands[brand]?.seeds };
  //#end
  //#brands
  const LADDERS = { ...data.ladders, ...own.ladders };
  //#end
  const NAMED = { "minor-second": 1.067, "major-second": 1.125, "minor-third": 1.2, "major-third": 1.25, "perfect-fourth": 1.333, "augmented-fourth": 1.414, "perfect-fifth": 1.5, golden: 1.618 };
  const EXTENDS = "use a child theme (extends)";
  const digits = (n) => (/e/.test(n) ? n.toFixed(20).replace(/\.?0+$/, "") : String(n));
  const round = (n, places) => Math.round(n * 10 ** places) / 10 ** places || 0;
  const rootPx = data.rootSize;
  //#flat
  const pxOf = (text) => parseFloat(text) * (/rem\s*$/.test(text) ? rootPx : 1);
  //#end
  //#widths
  // a text in another unit is no number of px
  const pxOf = (text) => String(text).replace(/px|rem/, "") * (/m/.test(text) ? rootPx : 1);
  //#end
  const lengthText = (px, unit) => (unit === "rem" ? digits(round(px / rootPx, 4) || px / rootPx) + unit : digits(px) + (unit || ""));

  // ---- the seeds: which token each is, and what the caller wrote -----------------------------------------------------------------
  // the seed a token is, also where its base refers to another at a width or in a brand: it still holds the seed's values in the other modes
  const seedOf = {};
  for (const k in SD) seedOf[SD[k].token] = k;
  const isColour = (k) => SD[k].unit === undefined && typeof SD[k].value === "string";
  // the mode a seed's token varies by (its mode declarations), and what the two sides of a pair are named
  const modeNameOf = (k) => T[SD[k].token]?.dep[0];
  const modeOf = (k) => MODES[modeNameOf(k)];
  // a mode's values and their selectors, the default's first; and the values alone
  const valuesOf = (m) => [m.default, ...m.values.filter((v) => v !== m.default)];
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
  if (seeds != null) walk(seeds, "");

  const moved = {};
  for (const [p, v] of flat) {
    const wrong = (text) => fail('"' + p + '" ' + text);
    //#plain
    const k = [p, p + ".base", p + ".ratio"].find((x) => Object.hasOwn(SD, x));
    //#end
    //#brands
    const keyIn = (list) => [p, p + ".base", p + ".ratio"].find((x) => Object.hasOwn(list || {}, x));
    const k = keyIn(SD);
    if (!k) {
      const only = Object.keys(brands).filter((b) => keyIn(brands[b].seeds));
      if (only[0]) wrong('is a seed only in a brand: pass brand: "' + only.join('" or "') + '"');
    }
    const q = SD[k]?.token;
    if (brand) {
      // a page's call: the seeds the brand writes itself keep the brand's values (of a seed with modes, the cells it writes: movedAt)
      if (page && !T[q]?.dep.length && (own.seeds?.[k] || own.tokens?.[q])) continue;
      // the brand points this token at another: the call gives it a value again, over the theme's own entry
      //#end
      //#brands flat
      if (!page && q && !T[q].seed && !T[q].scale) {
      //#end
      //#brands widths
      if (!page && q && !T[q].seed && !T[q].scale && !T[q].kept) {
      //#end
      //#brands flat
        T[q] = data.tokens[q];
      //#end
      //#brands widths
        // (the brand has no value of a width here, the theme may)
        T[q] = { ...data.tokens[q], kept: undefined };
      //#end
      //#brands
        LADDERS[q] = data.ladders[q];
        delete R[q];
      }
    }
    //#end
    //#widths
    if (!k && /\.(at|when)(\.|$)/.test(p)) wrong("is a value for a width, which stays as built: " + EXTENDS);
    //#end
    if (!k) wrong('is not a seed of this theme' + nearPaths(p) + ': only a literal token or a scale\'s base or ratio moves at runtime: ' + EXTENDS);
    if (Array.isArray(v)) {
      if (!modeNameOf(k)) wrong('has one value here, not a pair: ' + EXTENDS);
      if (v.length !== 2) wrong('takes a pair of two values, [' + valuesOf(modeOf(k)).join(", ") + ']');
      if (modeOf(k).values.length !== 2) wrong('varies by ' + modeOf(k).values.length + " values, not two: " + EXTENDS);
    }
    const one = (x) => {
      const takes = (what, hint) => wrong("takes " + what + ", not " + JSON.stringify(x) + (hint || ""));
      if (isColour(k)) {
        const c = colourOf(String(x));
        if (c === undefined) {
          const t = String(x).trim();
          const hint = /^[0-9a-f]{3,8}$/i.test(t) ? ': write "#' + t + '"' : /^[a-z]+$|^(?:rgb|hsl)a?\(/i.test(t) && t.toLowerCase() !== "transparent" ? ": rgb(), hsl() and colour names are not read here" : "";
          takes("a colour as hex or oklch()", hint);
        }
        const n = normalize(c, true);
        if (options?.warn && Math.abs(n.c - c.c) > 0.001) options.warn(p);
        return n;
      }
      if (SD[k].px !== undefined) {
        if (!/^\s*(\d+\.?\d*|\.\d+)\s*(px|rem)?\s*$/.test(x) || !pxOf(x)) takes('a length above 0: write a number of px (18) or "18px"');
        return pxOf(x);
      }
      if (typeof SD[k].value === "number") {
        const n = /\d/.test(x) ? Number(String(x).replace(/ms\s*$/, "")) : NaN;
        if (!isFinite(n)) {
          if (Object.hasOwn(NAMED, x)) wrong('takes the ratio as a number, not the name "' + x + '": write ' + NAMED[x]);
          takes("a number");
        }
        // no limit is undefined, which no number is under or over
        const { min, max } = SD[k];
        if (n < min || n > max) takes("a number from " + min + (max ? " to " + max : ""));
        if (k.endsWith(".ratio") && n <= 1) wrong('takes a ratio above 1');
        return n;
      }
      // a length in a unit of its own (100%): a plain number is one in the slot's unit, and a rem slot prints px as rem
      const n = SD[k].unit === "rem" && /^-?[\d.]+px$/.test(x) ? pxOf(x) : x;
      if (Number.isFinite(n) && SD[k].unit) return lengthText(n, SD[k].unit);
      if (typeof x !== "string") takes("text");
      if (/[;{}<\n\r]/.test(x)) wrong('cannot hold ; { } < or a line break: ' + JSON.stringify(x));
      return x;
    };
    // a pair is [the mode's default value, its other value]; one value replaces both sides, as a child theme does (Q841)
    moved[k] = [].concat(v).map(one);
  }

  // ---- what changes: the tokens of the moved seeds, the steps of their scales, and everything that reads them ------------------
  const readers = {};
  const reads = (from, to) => (readers[from] ||= []).push(to);
  // how a colour is made in a cell: as the entry says, or the cell's own way
  const ways = (r) => [r, ...r.cells.flatMap((c) => c.own || [])];
  // the token a variable is, by the text that opens a reference to it
  const pathOf = { __proto__: null };
  for (const p in T) pathOf["var(" + T[p].variable] = p;
  for (const p in T) {
    for (const [v] of JSON.stringify([T[p].text, T[p].fluid]).matchAll(/var\(--[\w-]+/g)) pathOf[v] && reads(pathOf[v], p);
    if (T[p].scale) reads(T[p].scale, p);
  }
  for (const p in R) {
    // a colour inside a value (path#n) moves the token that holds it
    reads(p, p.split("#")[0]);
    for (const r of ways(R[p])) {
      reads(r.source, p);
      for (const s of r.steps || [r]) if (s.fn === "contrast") for (const q of [].concat(s.args[0], s.args[2])) reads(q, p);
    }
  }
  //#flat
  const changed = new Set();
  const queue = [];
  //#end
  //#widths
  const changed = (touched[brand] ||= new Set());
  const queue = [...changed];
  //#end
  const touch = (p) => {
    if (!changed.has(p)) {
      changed.add(p);
      queue.push(p);
    }
  };
  // (a ratio is no token: null, which nothing reads)
  for (const k in moved) touch(SD[k].token);
  for (const p in T) if (moved[SC[T[p].scale]?.ratio]) touch(p);
  //#brands
  for (const p in page) touch(p);
  //#end
  while (queue.length) for (const q of readers[queue.shift()] || []) touch(q);

  // ---- values: a colour in one cell (the modes it is read under), from the moved seeds through the same functions the build runs ----
  const memo = {};
  // which side of a pair a cell reads: the mode's default value is the first, any other the second (Q843: the mode's own values, not a name)
  // (no cell: the token's base, where no mode has a value)
  const inCell = (m, cm) => (cm ? cm[m] ?? MODES[m].default : "");
  /** What the caller wrote for a seed, in one cell: a pair resolves its side per cell (Q852). */
  const movedAt = (k, cm) => {
    const m = moved[k];
    if (!m) return;
    //#widths
    // a width's own value stays as built
    const q = SD[k].token;
    if (cellFor({ cells: T[q]?.kept }, cm)) return;
    //#end
    //#brands flat
    const q = SD[k].token;
    //#end
    //#brands
    if (page && q && textAt(T[q], cm) !== textAt(data.tokens[q], cm)) return;
    //#end
    return m[+(m.length > 1 && cm && inCell(modeNameOf(k), cm) !== modeOf(k).default)];
  };
  // the cell that holds in a combination of modes: the data puts the one with the most modes first and the base's last (for a scale's step: the first that makes the step another way)
  const cellFor = (r, cm, step) => r?.cells?.find((c) => (!step || c.steps?.[step] !== undefined) && Object.entries(c.modes || {}).every(([m, v]) => inCell(m, cm) === v));
  // a ladder's anchor and row: as built, but for one over another colour (free: the labels its anchor may be), which is defined where that colour is and picks them again from the new one
  //#flat
  const ladderOf = (s) => {
  //#end
  //#widths
  // picked once, at the base (the first call of a run), for every width
  const ladderOf = (s) => (touched.r[brand + s] ||= ladderIn(s));
  const ladderIn = (s) => {
  //#end
    const l = LADDERS[s];
    if (!l.free || !changed.has(s)) return l;
    const c = colourAt(s, false);
    const row = c.c < 0.05 ? "neutral" : "";
    const gap = (label) => round(Math.abs(functions.ladderLightness(label, 50, 97.5, row) - c.l), 9);
    const anchor = l.free.reduce((a, b) => (gap(b) > gap(a) ? a : b));
    return { row, anchor, to: !l.live && anchor !== l.anchor };
  };
  const anchorOf = (r) => (r.anchor > 1 ? r.anchor : ladderOf(r.source).anchor);
  // a table step takes the curve's lightness for its cell's seed, as the build does (Q839)
  const curveAt = (r, src) => functions.ladderLightness(r.label, anchorOf(r), src.l * 100, ladderOf(r.source).row === "neutral");
  const colourAt = (p, cm) => (memo[[p, cm && Object.entries(cm).sort()]] ||= colourIn(p, cm));
  // the token a printed text is a plain reference to
  const refOf = (text) => pathOf[text.slice(0, -1)];
  const read = (text, cm) => {
    const q = refOf(text);
    const c = q ? colourAt(q, cm) : colourOf(text);
    return c || fail("cannot read the colour " + text);
  };
  const colourIn = (p, cm) => {
    const m = movedAt(seedOf[p], cm);
    if (m) return m;
    const cell = cellFor(R[p], cm) ?? cellFor(R[p], {});
    if (cell) {
      const r = cell.own || R[p];
      //#plain
      if (typeof r.pin === "string" || !changed.has(p)) return read(cell.value ?? textAt(T[p], cm));
      //#end
      //#brands
      // a brand's data holds no derived value (it follows from the brand's seeds), but for a step nothing can compute
      if (typeof r.pin === "string" || !changed.has(p) && (!brand || /null/.test(JSON.stringify(r.args || r.steps)))) return read(cell.value ?? textAt(T[p], cm));
      //#end
      const src = colourAt(r.source, cm);
      if (r.fn === "ladder") {
        // a linear or pinned step has a lightness of its own; a table's anchor is the seed
        if (r.l === undefined && r.label === anchorOf(r)) return normalize(src, true);
        return normalize(functions.ladder(src, r.l ?? curveAt(r, src), r.c ?? 1, r.h || 0));
      }
      const steps = r.steps || [r];
      let c = src;
      for (const s of steps) {
        if (s.args.includes(null)) fail(p + " has a " + s.fn + " step with a non-number argument: " + EXTENDS);
        if (s.fn === "contrast") {
          const list = s.args[0].map((q) => colourAt(q, cm));
          c = list[functions.contrast([c, ...(s.args[2] || []).map((q) => colourAt(q, cm))], list, s.args[1]).index];
        } else c = functions[s.fn](c, ...s.args);
      }
      return r.fn === "contrast" ? c : normalize(c);
    }
    return read(textAt(T[p], cm), cm);
  };
  const spell = (colour) => {
    const c = normalize(colour, true);
    const l = round(c.l, 4);
    const ch = l <= 0 || l >= 1 ? 0 : round(c.c, 4);
    const a = round(c.alpha, 4);
    return "oklch(" + l + " " + ch + " " + (ch === 0 ? 0 : round((round(c.h, 4) + 360) % 360, 4)) + (a >= 1 ? "" : " / " + a) + ")";
  };
  const seedText = (k, cm) => {
    //#flat
    const v = movedAt(k, cm) ?? SD[k].px ?? SD[k].value;
    return typeof v === "number" ? lengthText(v, SD[k].unit) : String(v);
    //#end
    //#plain widths
    const v = movedAt(k, cm);
    return typeof v === "number" ? lengthText(v, SD[k].unit) : v;
    //#end
    //#brands widths
    // one that is not moved is what the data at this width has
    const m = movedAt(k, cm);
    const s = m === undefined ? own.seeds?.[k] || data.seeds[k] : SD[k];
    const v = m ?? s.px ?? s.value;
    return typeof v === "number" ? lengthText(v, s.unit) : String(v);
    //#end
  };
  // the number a scale grows from in a cell: the seed's, or the one a reference leads to
  const baseOf = (s, cm) => {
    //#flat
    const px = (p) => {
      const x = valueAt(p, cm);
      const q = refOf(x);
      return q ? px(q) : pxOf(x);
    };
    //#end
    //#widths
    // the text x in the slot of p, or what p holds: a reference, calc(a * 2) and calc(a + b), one inside another; a rem in a px slot stays a text, as the steps are in rem there
    const px = (p, x = valueAt(p, cm)) => {
      const q = refOf(x);
      const [, a, op, b] = /^calc\((.*) ([*+]) (\S+)\)$/.exec(x) || [];
      if (q) return px(q);
      if (op === "+") return pxOf(px(p, a)) + pxOf(px(p, b));
      if (a) return String(px(p, a)).replace(/[\d.]+/, (n) => n * px(p, b));
      return (SD[seedOf[p]] || SC[T[p].scale])?.unit === "rem" ? pxOf(x) : x;
    };
    //#end
    const sc = SC[s];
    //#flat
    const n = movedAt(sc.base, cm) ?? (refOf(textAt(T[s], cm)) ? px(s) : cellFor(sc, cm)?.value ?? SD[sc.base].px ?? SD[sc.base].value);
    if (!(n > -Infinity)) fail(s + " grows from a value it cannot read: " + EXTENDS);
    return n;
    //#end
    //#widths
    return movedAt(sc.base, cm) ?? (/var\(/.test(textAt(T[s], cm)) ? px(s) : cellFor(sc, cm)?.value ?? sc.value ?? SD[sc.base].px ?? SD[sc.base].value);
    //#end
  };
  const stepText = (p, cm) => {
    const s = T[p].scale;
    const name = p.slice(s.length + 1);
    const sc = { ...SC[s], ...cellFor(SC[s], cm, name) };
    //#flat
    const base = baseOf(s, cm);
    //#end
    //#widths
    const from = baseOf(s, cm);
    const base = pxOf(from);
    //#end
    // a mode's own ratio stays, as in a child theme
    const ratio = movedAt(sc.ratio, cm) ?? SD[sc.ratio]?.value ?? sc.ratio;
    // a live scale's own tokens: the ratio, and the unitless px the rounded steps read
    if (name === "ratio") return digits(ratio);
    //#widths
    // over a text such as 1.25em the build leaves the step to the browser: as printed, with the ratio that holds
    if (isNaN(base)) return textAt(T[p], cm).replace(/pow\([\d.]+/, "pow(" + ratio);
    //#end
    if (name === "px") return digits(base);
    const precision = sc.precision ?? 10;
    const at = (n, r) => functions[sc.curve](n, ...(sc.curve === "modular" ? [r] : []), sc.steps[name], precision);
    //#flat
    const unit = sc.unit;
    //#end
    //#widths
    const unit = /rem/.test(from) ? "rem" : sc.unit;
    //#end
    // a step that grows with the width: what the large end does not write is the small end's
    const f = sc.fluid;
    return f ? functions.fluid([at(base, ratio), at(f.base ?? base, f.ratio ?? ratio), f.from, f.to, f.follow], unit, rootPx) : lengthText(at(base, ratio), unit);
  };
  /** A token's text in one combination of its modes: one level per mode it depends on, "" for the default and for a value with no text of its own. */
  const textAt = (t, cm) => t.dep.reduce((text, m) => (typeof text === "string" ? text : text[inCell(m, cm)] ?? text[""]), t.text);
  //#brands
  // set for the last rule: the tokens' own values, as the sheet prints them
  let asTheme;
  //#end
  /** What a changed token holds in one full combination of the modes it depends on: an expression as printed (the browser recomputes it), a colour or a scale step recomputed here, a seed as written. */
  const valueAt = (p, cm) => {
    const t = T[p];
    //#brands
    if (asTheme) return textAt(data.tokens[p], cm);
    //#end
    // a step a scale pins in some cell has cells: the text there, or none where it follows the seed; a value that holds worked-out colours: its text, cut where they stand
    const v = cellFor(t, cm)?.v;
    if (v) return [].concat(v).map((x, i) => (i % 2 ? spell(colourAt(x, cm)) : x)).join("");
    const printed = textAt(t, cm);
    const k = seedOf[p];
    const m = movedAt(k, cm);
    if (m !== undefined) return isColour(k) ? spell(m) : seedText(k, cm);
    //#brands
    // a page's call reads a seed the brand writes itself: one length, number or text is in the seed's own entry
    if (t.seed && !isColour(k) && !t.dep.length) return seedText(k, cm);
    //#end
    // a size that runs between two others: its line between what they are now
    const line = cellFor({ cells: t.fluid }, cm)?.line;
    if (line) return functions.fluid(line, printed, rootPx, (x) => refOf(x) && valueAt(refOf(x), cm));
    //#flat
    if (t.scale && t.form !== "expression") return stepText(p, cm);
    //#end
    //#widths
    // a live scale is an expression at the base too
    if (t.scale && base.tokens[p].form !== "expression") return stepText(p, cm);
    //#end
    // a colour the build worked out; a live one is printed as an expression the browser recomputes from the seed's variable, but for a table step's lightness, which depends on the seed's and is written again
    const cell = cellFor(R[p], cm);
    const r = cell && (cell.own || R[p]);
    const step = r?.label && r.l === undefined;
    if (cell && /^oklch\([\d.]/.test(printed) || step && ladderOf(r.source).to) return spell(colourAt(p, cm));
    if (step) {
      const source = "var(" + T[r.source].variable + ")";
      if (r.label === anchorOf(r)) return source;
      return "oklch(from " + source + " " + digits(round(curveAt(r, colourAt(r.source, cm)) * 100, 4)) + "% " + (r.c < 1 ? "calc(c * " + r.c + ")" : "c") + " h)";
    }
    return printed;
  };
  /** The token over the modes in rest, the rest fixed in cm: a toggle expression in the registry's order (ADR 0003 decision 4), the plain value when every leg is the same (the island file's rule, Q840). */
  const toggled = (p, rest, cm) => {
    if (!rest.length) return valueAt(p, cm);
    const m = rest[0];
    const legs = MODES[m].toggles.map((t) => [t[1], toggled(p, rest.slice(1), { ...cm, [m]: t[0] })]);
    return legs.every((l) => l[1] === legs[0][1]) ? legs[0][1] : legs.map((l) => "var(" + l[0] + ", " + l[1] + ")").join(" ");
  };

  // ---- the rules: S's own, over every mode its tokens depend on; then the copies of each mode value's block, descendants of S (ADR 0003 decision 9) ----
  const lines = [];
  //#brands
  // every line by its token and mode value: a page's call hands them to its calls for the brands, which write only what is another value there
  const texts = {};
  const put = (list, key, line) => {
    texts[key] = line;
    //#end
    //#brands flat
    if (page?.[key] !== line) list.push(line);
    //#end
    //#brands widths
    list.push(page?.[key] !== line ? line : [line]);
    //#end
    //#brands
  };
  //#end
  const copies = {};
  for (const p in T) {
    if (!changed.has(p) || T[p].off) continue; // a token the sheet left out (tokens: used) is worked out, never written
    const D = T[p].dep;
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
    for (const m of new Set(D.concat(T[p].vary || [], data.tokens[p].dep))) {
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
  //#flat
  const rule = (selector, lines) => "  " + selector + " {\n" + lines.map((l) => "    " + l).join("\n") + "\n  }";
  //#end
  //#widths
  const rule = (selector, lines) => [selector, lines];
  //#end
  //#plain
  const inside = (s) => sel + " :where(" + s + ")";
  //#end
  //#brands
  const attr = data.brand.slice(8, data.brand.indexOf("="));
  // a brand's configured selector counts where the element has no brand attribute (the attribute wins, as in the sheet)
  const classOf = (b) => (brands[b].selector ? ", " + brands[b].selector + ":where(:not(" + attr + "]))" : "");
  // the end of a list of selectors that holds the brands' own, but for one brand's; and the default brand
  const classes = (not) => Object.keys(brands).map((b) => (b !== not && classOf(b)) || "").join("");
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
  const start = brand || !below ? out : part;
  if (lines.length) start.push(rule(home, lines));
  //#end
  for (const m in MODES) {
    const info = MODES[m];
    // the parts that fix a value (sets) come before the mode's own blocks, as in the sheet: an attribute on the same element wins
    for (const [v, s] of [...(info.sets || []), ...valuesOf(info).map((v) => info.selectors.find((x) => x[0] === v))]) {
      const block = copies[m]?.[v];
      //#plain
      if (block) out.push(rule(inside(s), block));
      //#end
      //#brands
      if (block?.length) {
        out.push(rule(inside(s), block));
        if (start === part) part.push(rule(near(sel, main, attr + "]:not(" + main + ")" + classes(), ":where(" + s + ")"), block));
      }
      //#end
    }
  }
  //#widths
  const vars = {};
  // a live seed, or a live scale's ratio, which is a token beside its steps; and the unitless px token its rounded steps read
  for (const k in moved)
    for (const p of [SD[k].token ?? k.replace(".scale.", "."), SD[k].token + ".px"]) {
      const t = T[p];
      if (SD[k].live && t && !t.off && !t.dep.length) vars[t.variable] = valueAt(p, {});
    }
  //#end
  //#brands
  let back = [];
  if (page) return out;
  if (brand) {
    // a brand nested in this one: its own block re-declares what a brand changes; the tokens only this call changes go back to the theme's values there, as the sheet prints them
    asTheme = true;
    for (const p in T) if (changed.has(p) && !T[p].off && !T[p].brand) back.push(T[p].variable + ": " + toggled(p, data.tokens[p].dep, {}) + ";");
    if (back.length) back = [rule(mine + " :where(" + others + ")" + below, back)];
  } else if (lines.length) {
    // an element with a brand starts from the theme's new values (one with the brand on the theme's root has other ones below it), and each brand then writes what is another value in it
    out.push(rule(sel + " :where(" + attr + "]" + classes() + ")", lines));
    if (below) part.push(rule(sel + " :where(" + main + ")", lines));
    //#end
    //#brands flat
    for (const b in brands) out.push(...retheme(seeds, { selector: sel, brand: b }, texts));
    //#end
    //#brands widths
    for (const b in brands) out.push(...rethemeAt(data, touched, seeds, { selector: sel, brand: b }, texts));
    //#end
    //#brands
  }
  //#end
  //#flat
  const vars = {};
  for (const k in moved) {
    // a live scale's ratio is a token beside its steps
    const t = T[SD[k].token ?? k.replace(".scale.", ".")];
    if (SD[k].live && t && !t.off && !t.dep.length) vars[t.variable] = isColour(k) ? spell(moved[k][0]) : seedText(k, {});
  }
  // a live length scale's base also moves the unitless px token its rounded steps read (Q842)
  for (const s in SC) {
    const t = T[s + ".px"];
    if (moved[SC[s].base] && SD[SC[s].base].live && t && !t.off && !t.dep.length) vars[t.variable] = digits(baseOf(s, {}));
  }
  //#end
  //#plain widths
  return { lists: { [data.layer]: out }, vars };
  //#end
  //#plain flat
  return { css: out.length ? "@layer " + data.layer + " {\n" + out.join("\n\n") + "\n}\n" : "", vars };
  //#end
  //#brands
  // a layer per kind of call, so the order of the sheets decides nothing: what a brand puts back, the page's, a selector's in the brands inside it, a brand's, then a selector's and a brand's under a selector
  const layers = ["back", "page", "inner", "brand", "part", "part-brand"].map((n) => data.layer + "." + n);
  //#end
  //#brands widths
  return { lists: { [layers[0]]: back, [layers[brand ? (below ? 5 : 3) : below ? 2 : 1]]: out, [layers[4]]: part }, first: "@layer " + layers.join(", ") + ";\n", vars };
  //#end
  //#brands flat
  const wrap = (name, list) => (list.length ? "@layer " + name + " {\n" + list.join("\n\n") + "\n}\n" : "");
  const body = wrap(layers[0], back) + wrap(layers[brand ? (below ? 5 : 3) : below ? 2 : 1], out) + wrap(layers[4], part);
  return { css: body && "@layer " + layers.join(", ") + ";\n" + body, vars };
  //#end
}`;
/** The text a theme without brands in its sheet prints. */
export const RETHEME_SOURCE = formOf(TEXT, false);
/** The text a theme with brands prints: `retheme(seeds, { brand })` too. */
export const RETHEME_BRANDS_SOURCE = formOf(TEXT, true);
/** The same two for a theme with width values. */
export const RETHEME_WIDTHS_SOURCE = formOf(TEXT, false, true);
export const RETHEME_BRANDS_WIDTHS_SOURCE = formOf(TEXT, true, true);
