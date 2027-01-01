// The clamp of a fluid size at runtime, as the source text `derivations.js` prints for a theme that has one (the same numbers as `fluidText`, from two ends that may be another size's text). Plain JS with no `${` and no backtick.
export const FLUID_SOURCE = String.raw`/** The line between two sizes: [small, large, from, to, follow], an end a number of px or a text; slot is the unit, or a text in it; read gives the text a var() holds. */
function fluid(line, slot, root, read) {
  const unit = /rem/.test(slot) ? "rem" : "px";
  const [small, large, from, to, follow] = line;
  const grows = follow ? "cqi" : "vw";
  const r4 = (n) => Math.round(n * 1e4) / 1e4;
  // the small or the large end of a text, in px: a reference, a product or a sum of them, a line of its own, a length
  const px = (x, end) => {
    if (typeof x === "number") return x;
    const held = read(x);
    if (held) return px(held, end);
    const c = /^clamp\((\S+), \S+ (.) \S+, (\S+)\)$/.exec(x);
    if (c) return px((c[2] === "+") === end ? c[3] : c[1]);
    const m = /^calc\((.*) ([*+]) (\S+)\)$/.exec(x);
    if (m) return m[2] === "*" ? px(m[1], end) * m[3] : px(m[1], end) + px(m[3], end);
    return parseFloat(x) * (/rem$/.test(x) ? root : 1);
  };
  const k = unit === "rem" ? root : 1;
  const [s, l] = [px(small, false), px(large, true)].map((n) => (k > 1 ? r4(n / k) || n / k : n));
  if (s === l) return r4(s) + unit;
  const slope = (l - s) * k / (to - from);
  return "clamp(" + r4(Math.min(s, l)) + unit + ", " + r4(s - slope * from / k) + unit + (slope < 0 ? " - " : " + ") + (r4(Math.abs(slope * 100)) || Math.abs(slope * 100)) + grows + ", " + r4(Math.max(s, l)) + unit + ")";
}`;
