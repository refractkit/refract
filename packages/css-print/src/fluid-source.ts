// The clamp of a fluid size at runtime, as the source text `derivations.js` prints for a theme that has one (the same numbers as `fluidText`, from two ends that may be another size's text). Plain JS with no `${` and no backtick.
export const FLUID_SOURCE = String.raw`/** The line between two sizes: [small, large, from, to, follow], an end a number of px or a text; slot is the unit, or a text in it; read gives the text a var() holds. */
function fluid(line, slot, root, read) {
  const unit = /rem/.test(slot) ? "rem" : "px";
  const [small, large, from, to, follow] = line;
  const grows = follow ? "cqi" : "vw";
  const r4 = (n) => Math.round(n * 1e4) / 1e4;
  // a text in px at one width: a reference, a product or a sum of them, a line of its own, a length
  const px = (x, width) => {
    if (typeof x === "number") return x;
    const held = read(x);
    if (held) return px(held, width);
    const c = /^clamp\((\S+), (\S+) ([+-]) ([\d.]+)(vw|cqi), (\S+)\)$/.exec(x);
    if (c) {
      const [low, a, high] = [px(c[1]), px(c[2]), px(c[6])];
      // one that follows something else has no width here: its own end of that side
      if (c[5] !== grows) return (c[3] === "+") === (width === from) ? low : high;
      const n = Math.min(high, Math.max(low, a + (c[3] + 1) * c[4] * width / 100));
      return [low, high].find((e) => Math.abs(e - n) < 0.002) ?? n;
    }
    const m = /^calc\((.*) ([*+]) (\S+)\)$/.exec(x);
    if (m) return m[2] === "*" ? px(m[1], width) * m[3] : px(m[1], width) + px(m[3], width);
    return parseFloat(x) * (/rem$/.test(x) ? root : 1);
  };
  const k = unit === "rem" ? root : 1;
  const [s, l] = [px(small, from), px(large, to)].map((n) => (k > 1 ? r4(n / k) || n / k : n));
  if (s === l) return r4(s) + unit;
  const slope = (l - s) * k / (to - from);
  return "clamp(" + r4(Math.min(s, l)) + unit + ", " + r4(s - slope * from / k) + unit + (slope < 0 ? " - " : " + ") + (r4(Math.abs(slope * 100)) || Math.abs(slope * 100)) + grows + ", " + r4(Math.max(s, l)) + unit + ")";
}`;
