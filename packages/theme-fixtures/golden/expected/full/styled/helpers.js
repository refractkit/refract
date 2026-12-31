// The theme's queries, modes and states for your own styled components: `${media.up("md")`…`}`. No directive, and no import of styled-components.
const above = (lo) => `(width >= ${lo}px)`;
const below = (hi) => `(width < ${hi}px)`;
const span = (lo, hi) => `(${lo}px <= width < ${hi}px)`;
const BP = {};
// `at` is "" where the query holds everywhere and null where there is nothing to print; the last piece keeps a declaration with no `;`, or a `//` comment, from taking what comes after the helper
const tag = (at, query) =>
  Object.assign((strings, ...values) => (block(strings, query), at === null ? [] : [at && `${at} ${query}{`, ...strings.flatMap((text, i) => [text, values[i]]), at ? "\n;}" : "\n;"]), { query });
const none = /*#__PURE__*/ tag(null, "not all");
// the widths from `lo` to `hi`, where an edge under 1 or at infinity is none; nothing for a name the theme has not (its width is no number) and for edges in the wrong order
const win = (lo, hi) =>
  lo < hi ? tag((lo > 0 || hi < 1 / 0) && "@media", hi < 1 / 0 ? (lo > 0 ? span(lo, hi) : below(hi)) : above(lo)) : none;
// development only: a bundler drops the block for production
let unknown = () => {};
let block = () => {};
try {
  if (process.env.NODE_ENV !== "production") {
    unknown = (fn, what, name, known, has = "this theme has") => {
      if (!Object.keys(known).includes(name)) throw new Error(`${fn}: unknown ${what} "${name}": ${has} ${Object.keys(known).map((k) => `"${k}"`).join(", ") || "none here"}`);
    };
    block = (strings, helper, example = 'media.up("md")') => {
      if (!Array.isArray(strings)) throw new Error(`the helper for ${helper} takes its block in backticks: \${${example}\`color: red;\`}`);
    };
  }
} catch {}
const box = (key, [anchor, establish, sizes]) => {
  const size = (edge, name) => {
    unknown(`container.${key}.${edge}()`, "size", name, sizes, `"${key}" has`);
    return Object.prototype.hasOwnProperty.call(sizes, name) ? sizes[name] : undefined;
  };
  return {
    up: (name) => {
      const found = size("up", name);
      return found ? tag(found[0], found[1]) : none;
    },
    down: (name) => {
      const found = size("down", name);
      return found ? tag("@container", found[2]) : none;
    },
    establish,
    anchor,
  };
};
// a container the theme has not answers as one, to say so where it is used
const stub = (key, all) => {
  const say = (what) => unknown(`container.${key}.${what}`, "container", key, all);
  return {
    up: () => (say("up()"), none),
    down: () => (say("down()"), none),
    get establish() { say("establish"); return ""; },
    get anchor() { say("anchor"); return ""; },
  };
};
const containers = (data) =>
  new Proxy(Object.fromEntries(Object.entries(data).map(([k, c]) => [k, box(k, c)])), {
    get: (all, key) => (typeof key !== "string" || key in all ? Reflect.get(all, key) : stub(key, all)),
  });

/** The theme's breakpoints, with the edges of its own rules: `up` from the breakpoint, `down` below it, `only` up to the next one, `between` from the first up to the second. `widths` are in px. */
export const media = {
  up: (name) => win(BP[name], 1 / 0),
  down: (name) => win(-1, BP[name]),
  only: (name) => win(BP[name], Math.min(...Object.values(BP).filter((v) => v > BP[name]))),
  between: (from, to) => win(BP[from], BP[to]),
  widths: BP,
};
// development only: a bundler drops the block for production
try {
  if (process.env.NODE_ENV !== "production") {
    const methods = media;
    const width = (name) => `${BP[name]}px`;
    for (const edge of ["up", "down", "only", "between"]) {
      const real = methods[edge];
      methods[edge] = (...names) => {
        for (let i = 0; i < (edge === "between" ? 2 : 1); i++) unknown(`media.${edge}()`, "breakpoint", String(names[i]), BP);
        const [a = "", b = ""] = names;
        if (edge === "between" && BP[a] >= BP[b]) throw new Error(`media.between(): "${a}" (${width(a)}) is not below "${b}" (${width(b)}); write the lower breakpoint first`);
        return real(...names);
      };
    }
  }
} catch {}

/** The theme's containers: `up` and `down` query one by its sizes, `establish` is the declaration that makes an element one, `anchor` the class that does. */
export const container = /*#__PURE__*/ containers({});
const blocks = (wraps, what) => (strings, ...values) =>
  (block(strings, what, what), wraps.flatMap((w) => [`${w.join("{")}{`, ...strings.flatMap((text, i) => [text, values[i]]), `\n;${"}".repeat(w.length)}`]));
const modeTag = ([nested, global, selector], what) => Object.assign(blocks(nested, what), { global: blocks(global, `${what}.global`), selector });
const off = /*#__PURE__*/ modeTag([[], [], ""], "mode");
// what the theme has not answers as a tag, to say so where it is used
const missing = (say) =>
  Object.defineProperties(() => (say(), []), { global: { get: () => (say(), off.global) }, selector: { get: () => (say(), "") } });
const named = (of, other) =>
  new Proxy(of, { get: (all, key) => (typeof key !== "string" || key in all || key === "toJSON" || key === "then" ? Reflect.get(all, key) : other(key)) });
const modes = (data) =>
  named(
    Object.fromEntries(Object.entries(data).map(([m, values]) => [m, named(Object.fromEntries(Object.entries(values).map(([v, d]) => [v, modeTag(d, `mode.${m}.${v}`)])), (v) => missing(() => unknown(`mode.${m}`, "value", v, values, `"${m}" has`)))])),
    (m) => new Proxy(missing(() => unknown("mode", "mode", m, data)), { get: (of, key) => (typeof key === "string" && key !== "then" ? of : undefined) }),
  );
const states = (data) =>
  named(Object.fromEntries(Object.entries(data).map(([s, [wraps, selector]]) => [s, Object.assign(blocks(wraps, `state.${s}`), { selector })])), (s) => missing(() => unknown("state", "state", s, data)));
let amounts = () => {};
// development only: a bundler drops the block for production
try {
  if (process.env.NODE_ENV !== "production") {
    amounts = (fn, colours, amount) => {
      for (const c of colours) if (typeof c === "string" && /^[\d.]+%$/.test(c)) throw new Error(`${fn}(): the colour is ${c}; write the colours first: mix(a, b, "30%")`);
      for (const c of colours) if (typeof c !== "string") throw new Error(`${fn}(): the colour is ${c === null || c === undefined ? c : typeof c}; a wrong key of vars gives undefined, a group is an object (its own value is under \`base\`)`);
      // a percentage is Sass's number with a unit; any other text its quoted string
      const percent = typeof amount === "string" && /^[+-]?(\d*\.)?\d+%$/.test(amount);
      const later = typeof amount === "string" && amount.includes("(");
      const ok = later || (fn === "alpha" ? percent || Number.isFinite(amount) : percent && parseFloat(amount) >= 0 && parseFloat(amount) <= 100);
      const said = typeof amount === "string" && !percent ? JSON.stringify(amount) : String(amount);
      if (!ok) throw new Error(fn === "alpha" ? `alpha(): the alpha ${said} is no number or percentage; write 0.2 or 20%.` : `mix(): ${said} is no percentage from 0% to 100%; write 30%.`);
    };
  }
} catch {}

/** `mode.<mode>.<value>` applies its block where the value is in force: the nearest element that sets the mode wins. `.global` is for the top level of a global style, `.selector` sets the value. */
export const mode = /*#__PURE__*/ modes({"theme":{"light":[[["&:where([data-df-theme=\"light\"], [data-df-theme=\"light\"] *):not(:where([data-df-theme=\"light\"] [data-df-theme=\"dark\"], [data-df-theme=\"light\"] [data-df-theme=\"dark\"] *)), &:where([data-df-theme=\"light\"] [data-df-theme=\"dark\"] [data-df-theme=\"light\"], [data-df-theme=\"light\"] [data-df-theme=\"dark\"] [data-df-theme=\"light\"] *)"],["@media not all and (prefers-color-scheme: dark)","&:not(:where([data-df-theme], [data-df-theme] *))"]],[["[data-df-theme=\"light\"]"],["@media not all and (prefers-color-scheme: dark)",":root:not(:where([data-df-theme]))"]],"[data-df-theme=\"light\"]"],"dark":[[["&:where([data-df-theme=\"dark\"], [data-df-theme=\"dark\"] *):not(:where([data-df-theme=\"dark\"] [data-df-theme=\"light\"], [data-df-theme=\"dark\"] [data-df-theme=\"light\"] *)), &:where([data-df-theme=\"dark\"] [data-df-theme=\"light\"] [data-df-theme=\"dark\"], [data-df-theme=\"dark\"] [data-df-theme=\"light\"] [data-df-theme=\"dark\"] *)"],["@media (prefers-color-scheme: dark)","&:not(:where([data-df-theme], [data-df-theme] *))"]],[["[data-df-theme=\"dark\"]"],["@media (prefers-color-scheme: dark)",":root:not(:where([data-df-theme]))"]],"[data-df-theme=\"dark\"]"]},"tone":{"accent":[[["&:not(:where(:where([data-df-tone=\"neutral\"], [data-df-tone=\"danger\"]), :where([data-df-tone=\"neutral\"], [data-df-tone=\"danger\"]) *):not(:where(:where([data-df-tone=\"neutral\"], [data-df-tone=\"danger\"]) [data-df-tone=\"accent\"], :where([data-df-tone=\"neutral\"], [data-df-tone=\"danger\"]) [data-df-tone=\"accent\"] *))):not(:where(:where([data-df-tone=\"neutral\"], [data-df-tone=\"danger\"]) [data-df-tone=\"accent\"] :where([data-df-tone=\"neutral\"], [data-df-tone=\"danger\"]), :where([data-df-tone=\"neutral\"], [data-df-tone=\"danger\"]) [data-df-tone=\"accent\"] :where([data-df-tone=\"neutral\"], [data-df-tone=\"danger\"]) *))"]],[["[data-df-tone=\"accent\"], :root:not(:where([data-df-tone]))"]],"[data-df-tone=\"accent\"]"],"neutral":[[["&:where([data-df-tone=\"neutral\"], [data-df-tone=\"neutral\"] *):not(:where([data-df-tone=\"neutral\"] :where([data-df-tone=\"accent\"], [data-df-tone=\"danger\"]), [data-df-tone=\"neutral\"] :where([data-df-tone=\"accent\"], [data-df-tone=\"danger\"]) *)), &:where([data-df-tone=\"neutral\"] :where([data-df-tone=\"accent\"], [data-df-tone=\"danger\"]) [data-df-tone=\"neutral\"], [data-df-tone=\"neutral\"] :where([data-df-tone=\"accent\"], [data-df-tone=\"danger\"]) [data-df-tone=\"neutral\"] *)"]],[["[data-df-tone=\"neutral\"]"]],"[data-df-tone=\"neutral\"]"],"danger":[[["&:where([data-df-tone=\"danger\"], [data-df-tone=\"danger\"] *):not(:where([data-df-tone=\"danger\"] :where([data-df-tone=\"accent\"], [data-df-tone=\"neutral\"]), [data-df-tone=\"danger\"] :where([data-df-tone=\"accent\"], [data-df-tone=\"neutral\"]) *)), &:where([data-df-tone=\"danger\"] :where([data-df-tone=\"accent\"], [data-df-tone=\"neutral\"]) [data-df-tone=\"danger\"], [data-df-tone=\"danger\"] :where([data-df-tone=\"accent\"], [data-df-tone=\"neutral\"]) [data-df-tone=\"danger\"] *)"]],[["[data-df-tone=\"danger\"]"]],"[data-df-tone=\"danger\"]"]},"size":{"sm":[[["&:where([data-df-size=\"sm\"], [data-df-size=\"sm\"] *):not(:where([data-df-size=\"sm\"] :where([data-df-size=\"md\"], [data-df-size=\"lg\"]), [data-df-size=\"sm\"] :where([data-df-size=\"md\"], [data-df-size=\"lg\"]) *)), &:where([data-df-size=\"sm\"] :where([data-df-size=\"md\"], [data-df-size=\"lg\"]) [data-df-size=\"sm\"], [data-df-size=\"sm\"] :where([data-df-size=\"md\"], [data-df-size=\"lg\"]) [data-df-size=\"sm\"] *)"]],[["[data-df-size=\"sm\"]"]],"[data-df-size=\"sm\"]"],"md":[[["&:not(:where(:where([data-df-size=\"sm\"], [data-df-size=\"lg\"]), :where([data-df-size=\"sm\"], [data-df-size=\"lg\"]) *):not(:where(:where([data-df-size=\"sm\"], [data-df-size=\"lg\"]) [data-df-size=\"md\"], :where([data-df-size=\"sm\"], [data-df-size=\"lg\"]) [data-df-size=\"md\"] *))):not(:where(:where([data-df-size=\"sm\"], [data-df-size=\"lg\"]) [data-df-size=\"md\"] :where([data-df-size=\"sm\"], [data-df-size=\"lg\"]), :where([data-df-size=\"sm\"], [data-df-size=\"lg\"]) [data-df-size=\"md\"] :where([data-df-size=\"sm\"], [data-df-size=\"lg\"]) *))"]],[["[data-df-size=\"md\"], :root:not(:where([data-df-size]))"]],"[data-df-size=\"md\"]"],"lg":[[["&:where([data-df-size=\"lg\"], [data-df-size=\"lg\"] *):not(:where([data-df-size=\"lg\"] :where([data-df-size=\"sm\"], [data-df-size=\"md\"]), [data-df-size=\"lg\"] :where([data-df-size=\"sm\"], [data-df-size=\"md\"]) *)), &:where([data-df-size=\"lg\"] :where([data-df-size=\"sm\"], [data-df-size=\"md\"]) [data-df-size=\"lg\"], [data-df-size=\"lg\"] :where([data-df-size=\"sm\"], [data-df-size=\"md\"]) [data-df-size=\"lg\"] *)"]],[["[data-df-size=\"lg\"]"]],"[data-df-size=\"lg\"]"]}});

/** `state.<state>` applies its block in the state, as the theme's parts have it, at a real pseudo-class's specificity. `.selector` is the selector alone. */
export const state = /*#__PURE__*/ states({"first":[[["&:nth-child(1 of :where(:not(style)))"]],":nth-child(1 of :where(:not(style)))"],"last":[[["&:nth-last-child(1 of :where(:not(style)))"]],":nth-last-child(1 of :where(:not(style)))"],"only":[[["&:nth-child(1 of :where(:not(style))):where(:nth-last-child(1 of :where(:not(style))))"]],":nth-child(1 of :where(:not(style))):where(:nth-last-child(1 of :where(:not(style))))"],"odd":[[["&:nth-child(odd of :where(:not(style)))"]],":nth-child(odd of :where(:not(style)))"],"even":[[["&:nth-child(even of :where(:not(style)))"]],":nth-child(even of :where(:not(style)))"],"empty":[[["&:empty"]],":empty"],"link":[[["&:any-link"]],":any-link"],"visited":[[["&:visited"]],":visited"],"target":[[["&:target"]],":target"],"placeholderShown":[[["&:placeholder-shown"]],":placeholder-shown"],"required":[[["&:is(:required, [aria-required=\"true\"])"]],":is(:required, [aria-required=\"true\"])"],"optional":[[["&:optional"]],":optional"],"autofill":[[["&:autofill"]],":autofill"],"hover":[[["@media (hover: hover)","&:hover:not(:where(:disabled, [disabled], [aria-disabled=\"true\"]))"]],":hover:not(:where(:disabled, [disabled], [aria-disabled=\"true\"]))"],"focus":[[["&:focus"]],":focus"],"focusVisible":[[["&:focus-visible"]],":focus-visible"],"focusWithin":[[["&:focus-within"]],":focus-within"],"active":[[["&:active:not(:where(:disabled, [disabled], [aria-disabled=\"true\"]))"]],":active:not(:where(:disabled, [disabled], [aria-disabled=\"true\"]))"],"current":[[["&[aria-current]:not(:where([aria-current=\"false\"]))"]],"[aria-current]:not(:where([aria-current=\"false\"]))"],"checked":[[["&:is(:checked, [aria-checked=\"true\"])"]],":is(:checked, [aria-checked=\"true\"])"],"indeterminate":[[["&:is(:indeterminate, [aria-checked=\"mixed\"])"]],":is(:indeterminate, [aria-checked=\"mixed\"])"],"selected":[[["&:is([aria-selected=\"true\"], option:checked)"]],":is([aria-selected=\"true\"], option:checked)"],"expanded":[[["&[aria-expanded=\"true\"]"]],"[aria-expanded=\"true\"]"],"open":[[["&:is([open], :popover-open)"]],":is([open], :popover-open)"],"pressed":[[["&[aria-pressed=\"true\"]"]],"[aria-pressed=\"true\"]"],"invalid":[[["&:is(:invalid, [aria-invalid]:not(:where([aria-invalid=\"false\"])))"]],":is(:invalid, [aria-invalid]:not(:where([aria-invalid=\"false\"])))"],"userInvalid":[[["&:user-invalid"]],":user-invalid"],"readOnly":[[["&:is([readonly], [aria-readonly=\"true\"])"]],":is([readonly], [aria-readonly=\"true\"])"],"disabled":[[["&:is(:disabled, [disabled], [aria-disabled=\"true\"])"]],":is(:disabled, [disabled], [aria-disabled=\"true\"])"]});

/** The colour with its alpha replaced by `a` (a number or a percentage), as relative colour: Chrome 131, Safari 18, Firefox 133. */
export const alpha = (colour, a) => (amounts("alpha", [colour], a), `oklch(from ${colour} l c h / ${a})`);

/** `pct` of `a` mixed into `b`, as `color-mix()` in oklch: Chrome 111, Safari 16.2, Firefox 113. */
export const mix = (a, b, pct = "50%") => (amounts("mix", [a, b], pct), `color-mix(in oklch, ${a} ${pct}, ${b})`);
