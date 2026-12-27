// `retheme`, as the source text the derivations module prints (ADR 0003 decision 9, ADR 0006 decision 4, ADR 0008 decision 6; M1.T4.S10 part 1). One text, two users: the CSS adapter prints it into `derivations.js` (which imports nothing), and the tests load
// that printed module and run it, so what is tested is what ships (the same pattern as `FunctionSpec.source`: the build evaluates the text it prints). It is plain JS with no `${` and no backtick, so it sits in a template literal as it is.
//
// What it reads: the module's own `data` and `functions` (the table the printer writes just above it: every function the module holds, by name; `normalize` and `parseColour` among them when the theme has a colour seed). What it does not do:
// `sets` copies (not yet: a follow-up after M1.T5.S7, context.md; `modes.<mode>.sets` in the derivations data is their input) and islands (build-time, ADR 0003 decision 7: they are in `refract.scopes.d1`, after the layer `retheme` writes into, so an island keeps what it re-declares). `retheme.apply` is `retheme-apply-source.ts`.
export const RETHEME_SOURCE = String.raw`/**
 * Re-declares the theme's seeds at runtime (ADR 0003 decision 9): seeds is a partial raw theme with a child theme's paths; the result is { css, vars }. css is complete: one rule for the selector (the theme root by default) with the changed tokens and
 * everything that follows from them, then their mode blocks; vars is the subset a page can set inline (live seeds no mode table re-declares).
 */
function retheme(seeds, options) {
  const sel = options !== undefined && options !== null && options.selector !== undefined ? String(options.selector) : ":root";
  if (/[;{}<\n\r]/.test(sel)) throw new Error("retheme: the selector " + JSON.stringify(sel) + " cannot hold ; { } < or a line break");
  // a selector list would put the rule's variables and the mode copies' selectors out of step: one selector, or :is(a, b)
  let depth = 0;
  for (const ch of sel) {
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    else if (ch === "," && depth === 0) throw new Error("retheme: the selector " + JSON.stringify(sel) + " is a list: use :is(a, b)");
  }
  const T = data.tokens;
  const R = data.resolved;
  const SC = data.scales;
  const SD = data.seeds;
  const MODES = data.modes;
  // the parser answers a colour or a refusal ({ no: code }): a refusal is no colour here, the error says what to write
  const colourOf = (text) => {
    const c = parseColour(text);
    return c.no === undefined ? c : undefined;
  };
  const fail = (message) => {
    throw new Error("retheme: " + message);
  };
  const NAMED = { "minor-second": 1.067, "major-second": 1.125, "minor-third": 1.2, "major-third": 1.25, "perfect-fourth": 1.333, "augmented-fourth": 1.414, "perfect-fifth": 1.5, golden: 1.618 };
  const EXTENDS = "use a child theme (extends)";
  const digits = (n) => {
    const s = String(n);
    if (!/e/i.test(s)) return s === "-0" ? "0" : s;
    return n.toFixed(20).replace(/\.?0+$/, "");
  };
  const round = (n, places) => Math.round(n * Math.pow(10, places)) / Math.pow(10, places) || 0;
  const rootPx = data.rootSize;

  // ---- the seeds: which token each is, and what the caller wrote -----------------------------------------------------------------
  const tokenOfSeed = {};
  for (const p in T) if (T[p].seed !== undefined) tokenOfSeed[T[p].seed] = p;
  for (const k in SD) if (tokenOfSeed[k] === undefined && SD[k].token !== null) tokenOfSeed[k] = SD[k].token;
  // a live scale's ratio is a token of its own (the scale's path and .ratio), which carries no seed path in the data
  for (const s in SC) if (SC[s].ratio !== undefined && tokenOfSeed[SC[s].ratio] === undefined && T[s + ".ratio"] !== undefined) tokenOfSeed[SC[s].ratio] = s + ".ratio";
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
    const seedKey = Object.hasOwn(SD, p) ? p : undefined;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      if (seedKey !== undefined) fail('"' + p + '" takes one value, not a structure: ' + EXTENDS);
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
    const k = Object.hasOwn(SD, p) ? p : Object.hasOwn(SD, p + ".base") ? p + ".base" : Object.hasOwn(SD, p + ".ratio") ? p + ".ratio" : undefined;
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
        if (options && options.warn && Math.abs(n.c - c.c) > 0.001) options.warn(p);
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
  if (!Object.keys(moved).length) return { css: "", vars: {} };

  // ---- what changes: the tokens of the moved seeds, the steps of their scales, and everything that reads them ------------------
  const readers = {};
  const reads = (from, to) => (readers[from] = readers[from] || []).push(to);
  const depsOf = (p) => {
    const r = R[p];
    if (r.fn === "ladder" && typeof r.pin === "string") return []; // pinned to a plain colour: it stays
    const list = [r.source];
    for (const c of r.cells) if (c.scope === undefined) list.push(...c.chain);
    const steps = r.fn === "chain" ? r.steps : [r];
    for (const s of steps) if (s.fn === "contrast" && Array.isArray(s.args[0])) list.push(...s.args[0], ...(s.args[2] || []));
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
  for (const s in SC) if (moved[SC[s].base] !== undefined || (SC[s].ratio !== undefined && moved[SC[s].ratio] !== undefined)) for (const p in T) if (T[p].scale === s) touch(p);
  while (queue.length) for (const q of readers[queue.shift()] || []) touch(q);

  // ---- values: a colour in one cell (the modes it is read under), from the moved seeds through the same functions the build runs ----
  const modeDefault = (m) => MODES[m].default;
  const memo = {};
  const keyOf = (p, cm) => p + "|" + Object.keys(cm).sort().map((m) => m + "=" + cm[m]).join(",");
  const pickDecl = (p, cm) => {
    let base;
    for (const d of T[p].decls) {
      if (d.scope !== undefined || d.bind === true) continue;
      if (d.mode === undefined) base = base || d;
      else if (cm[d.mode] === d.modeValue) return d;
    }
    return base;
  };
  // which side of a pair a cell reads: the mode's default value is the first, any other the second (Q843: the mode's own values, not a name)
  const sideOf = (p, cm) => {
    const m = modeNameOf(T[p].seed);
    return (cm[m] === undefined ? modeDefault(m) : cm[m]) === modeDefault(m) ? "light" : "dark";
  };
  const cellFor = (r, cm) => {
    const own = r.cells.filter((c) => c.scope === undefined);
    for (const c of own) if (c.modes !== undefined && Object.keys(c.modes).every((m) => (cm[m] !== undefined ? cm[m] : modeDefault(m)) === c.modes[m])) return c;
    return own.find((c) => c.modes === undefined) || own[0];
  };
  const colourAt = (p, cm) => {
    const key = keyOf(p, cm);
    if (memo[key] === undefined) memo[key] = colourIn(p, cm);
    return memo[key];
  };
  const read = (text) => {
    const c = colourOf(text);
    if (c === undefined) fail("cannot read the colour " + text);
    return c;
  };
  const colourIn = (p, cm) => {
    const t = T[p];
    if (t.form === "seed" && t.seed !== undefined) {
      const m = moved[t.seed];
      return m !== undefined ? (m.dark !== undefined && sideOf(p, cm) === "dark" ? m.dark : m.light) : read(pickDecl(p, cm).value);
    }
    if (R[p] !== undefined) {
      const r = R[p];
      const cell = cellFor(r, cm);
      if (!changed.has(p)) return read(cell.value);
      const cmc = cell.modes === undefined ? {} : cell.modes;
      const src = colourAt(cell.chain[cell.chain.length - 1], cmc);
      if (r.fn === "ladder") {
        if (r.anchor === true) return normalize(src, true);
        // a table step takes the curve's lightness for this cell's seed, as the build does (Q839); a linear or pinned step has its own
        const lad = data.ladders[r.source];
        return normalize(functions.ladder(src, r.l !== undefined ? r.l : functions.ladderLightness(r.label, lad.anchor, src.l * 100, lad.row === "neutral"), r.c, r.h));
      }
      const steps = r.fn === "chain" ? r.steps : [r];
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
    const d = pickDecl(p, cm);
    if (d.refs !== undefined && d.refs.length === 1 && /^var\(--[^,()]+\)$/.test(d.text.trim())) return colourAt(d.refs[0], cm);
    if (d.value !== undefined) return read(d.value);
    fail(p + " cannot be read in " + JSON.stringify(cm));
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
  const lengthText = (px, unit) => (unit === "rem" ? digits(Math.round((px / rootPx) * 1e4) / 1e4 || px / rootPx) + "rem" : unit === "px" || unit === "ms" ? digits(px) + unit : digits(px));
  const sv = (k) => (SD[k].px !== undefined ? SD[k].px : SD[k].value);
  // a seed's text in one cell: a pair on a moded length, number or text seed resolves its side per cell, as a colour does (Q852)
  const seedText = (k, p, cm) => {
    const m = moved[k];
    const v = m !== undefined ? (m.dark !== undefined && p !== undefined && sideOf(p, cm) === "dark" ? m.dark : m.light) : sv(k);
    return SD[k].px !== undefined || typeof SD[k].value === "number" ? lengthText(v, SD[k].unit) : String(v);
  };
  const cur = (k) => (moved[k] !== undefined ? moved[k].light : sv(k));
  const baseOf = (sc) => cur(sc.base);
  const ratioOf = (sc) => cur(sc.ratio);
  const stepText = (p) => {
    const s = T[p].scale;
    const sc = SC[s];
    const name = p.slice(s.length + 1);
    // a live scale's own tokens: the ratio, and the unitless px the rounded steps read
    if (name === "ratio") return digits(ratioOf(sc));
    if (name === "px") return digits(baseOf(sc));
    const precision = sc.precision === undefined ? 10 : sc.precision;
    return lengthText(sc.curve === "modular" ? functions.modular(baseOf(sc), ratioOf(sc), sc.steps[name], precision) : functions.multiples(baseOf(sc), sc.steps[name], precision), sc.unit);
  };
  const depOf = (p) => Object.keys(MODES).filter((m) => T[p].dep.includes(m));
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
  /** An expression token's text in one full combination of its modes: the declaration of the first mode, with the other modes' toggles resolved. */
  const exprAt = (p, cm) => {
    const D = depOf(p);
    const own = T[p].decls.filter((d) => d.scope === undefined && d.bind !== true);
    let d = own.find((x) => x.mode === undefined);
    let first;
    for (const m of D) {
      const hit = own.find((x) => x.mode === m && x.modeValue === cm[m]);
      if (hit !== undefined) {
        d = hit;
        first = m;
        break;
      }
    }
    let text = d.text;
    for (const m of D) if (m !== first) text = leg(text, toggleOf(m, cm[m]));
    return text;
  };
  /** What a changed token holds in one full combination of the modes it depends on: an expression as printed (the browser recomputes it), a colour or a scale step recomputed here, a seed as written. */
  const valueAt = (p, cm) => {
    const t = T[p];
    if (t.form === "expression") return exprAt(p, cm);
    // a step a scale pins in some cell has cells: the text there, or none where it follows the seed
    if (t.scale !== undefined) return (t.cells && cellFor(t, cm).v) || stepText(p);
    if (t.form === "seed" && t.seed !== undefined && !isColour(t.seed)) return seedText(t.seed, p, cm);
    if (R[p] !== undefined) {
      // a live colour tree is printed as an expression the browser recomputes from the seed's variable: re-declared as printed; a table step's lightness depends on the seed's, so it is the one number written again
      const d = pickDecl(p, cm);
      if (d !== undefined && d.value !== undefined && /^(?:oklch\(from |var\()/.test(d.value)) {
        const r = R[p];
        if (r.fn !== "ladder" || r.l !== undefined || r.anchor === true) return d.value;
        const lad = data.ladders[r.source];
        const cell = cellFor(r, cm);
        const src = colourAt(cell.chain[cell.chain.length - 1], cell.modes === undefined ? {} : cell.modes);
        const lightness = digits(round(functions.ladderLightness(r.label, lad.anchor, src.l * 100, lad.row === "neutral") * 100, 4)) + "%";
        const text = d.value.replace(/^(oklch\(from \S+ )[\d.]+%/, "$1" + lightness);
        if (text === d.value && !d.value.includes(" " + lightness + " ")) fail(p + " has no lightness to move: " + EXTENDS);
        return text;
      }
    }
    if (R[p] !== undefined || (t.form === "seed" && t.seed !== undefined)) return spell(colourAt(p, cm));
    return pickDecl(p, cm).value;
  };
  /** The token over the modes in rest, the rest fixed in cm: a toggle expression in the registry's order (ADR 0003 decision 4), the plain value when every leg is the same (the island file's rule, Q840). */
  const toggled = (p, rest, cm) => {
    if (!rest.length) return valueAt(p, cm);
    const m = rest[0];
    const legs = MODES[m].toggles.map((t) => [t[1], toggled(p, rest.slice(1), Object.assign({}, cm, { [m]: t[0] }))]);
    return legs.every((l) => l[1] === legs[0][1]) ? legs[0][1] : legs.map((l) => "var(" + l[0] + ", " + l[1] + ")").join(" ");
  };

  // ---- the rules: S's own, over every mode its tokens depend on; then the copies of each mode value's block, descendants of S (ADR 0003 decision 9) ----
  const own = [];
  const brandOwn = [];
  const copies = {};
  for (const p in T) {
    if (!changed.has(p) || T[p].off) continue; // a token the sheet left out (tokens: used) is worked out, never written
    const D = depOf(p);
    const line = T[p].variable + ": " + toggled(p, D, {}) + ";";
    own.push(line);
    if (T[p].brand) brandOwn.push(line);
    // vary: the modes the value varies by that no printed declaration is for (the sheet leaves a token that cannot change at build time out of those blocks): written here too, so a block of the mode re-declares what it reads
    for (const m of D.concat(T[p].vary || [])) {
      for (const v of MODES[m].values) {
        const line = T[p].variable + ": " + toggled(p, D.filter((x) => x !== m), { [m]: v }) + ";";
        ((copies[m] = copies[m] || {})[v] = copies[m][v] || []).push(line);
      }
    }
  }
  const rule = (selector, lines) => "  " + selector + " {\n" + lines.map((l) => "    " + l).join("\n") + "\n  }";
  const out = [];
  if (own.length) out.push(rule(sel, own));
  for (const m of Object.keys(MODES)) {
    const info = MODES[m];
    for (const v of [info.default, ...info.values.filter((x) => x !== info.default)]) {
      const lines = (copies[m] || {})[v];
      if (lines !== undefined) out.push(rule(sel + " :where(" + info.selectors.find((x) => x[0] === v)[1] + ")", lines));
    }
  }
  // the default brand's block: the root's values at the default brand, as the sheet writes it (descendants of S, like the mode copies)
  if (brandOwn.length) out.push(rule(sel + data.brand, brandOwn));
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
  return { css: out.length ? "@layer " + data.layer + " {\n" + out.join("\n\n") + "\n}\n" : "", vars };
}`;
