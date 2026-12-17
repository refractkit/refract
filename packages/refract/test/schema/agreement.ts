// The agreement matrix (A0002.2): inputs per schema position, built from a base theme that touches every position of
// the P7 grammar. Not random: positions x leaves, plus a fresh unknown key and a near-key child at each object.
type Json = unknown;
export type Seg = string | number;

export const leaves: [string, Json][] = [
  ["string", "x"],
  ["number", 3],
  ["true", true],
  ["null", null],
  ["tuple", [255, 0, 0]],
  ["empty list", []],
  ["empty object", {}],
  ["ref", { ref: "colors.red" }],
  ["ref+modifier", { ref: "colors.red", modifiers: [{ alpha: 0.5 }] }],
  ["ref+bad alpha", { ref: "colors.red", modifiers: [{ alpha: 2 }] }],
  ["ref non-string", { ref: 5 }],
  ["external", { external: "ext.x" }],
  ["token object", { base: "#f00" }],
  ["mode entry", { base: "#a00", modes: { theme: { dark: { base: "#0a0" } } } }],
  ["ladder pin", { l: 50 }],
  ["colour string", "oklch(51% 0.01 295)"],
  ["number below a minimum", -1],
  ["number above a maximum", 101],
  ["alpha -1", { ref: "colors.red", modifiers: [{ alpha: -1 }] }],
  ["pin l -1", { l: -1 }],
  ["pin l 101", { l: 101 }],
];

/** Keys put into every object position (value "x"): bad names, reserved names, near and unknown keys. */
export const keyLeaves = ["a.b", "min-height", "minHeight", "base", "px", "ratio", "mixins", "default", "ladr", "zzz", "$description", "ink 6"];

export const baseTheme = (): Record<string, unknown> => ({
  $schema: "x",
  format: 2,
  colors: {
    neutral: {
      $description: "d",
      $extensions: { k: 1 },
      base: "oklch(51% 0.010 295)",
      when: [],
      ladder: { labels: [50, 100], at: { 50: { l: 96.5, c: 0.9, h: 0 }, 100: "#eee" } },
      variants: {
        "ink-6": { ref: "colors.neutral.900", modifiers: [{ alpha: 0.06 }, { shift: 2 }] },
        tint: { base: "#f00", $description: "v", modes: { theme: { dark: { base: "#a00" } } } },
      },
      modes: { theme: { dark: { base: "#111", modes: { theme: { deep: { base: "#000" } } } } } },
    },
    red: { base: { external: "ext.red" } },
  },
  components: { icon: { $description: "c", parts: { slot: { $description: "p", css: { minHeight: 0, color: { ref: "colors.red" }, k: "v" }, vars: { "--a": "1", b: { ref: "colors.red" } } } } } },
});

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Every value position of `v` (the root excluded) and every object position (the root included). */
export function positions(v: unknown, path: Seg[] = [], out: { values: Seg[][]; objects: Seg[][] } = { values: [], objects: [] }) {
  if (isObj(v)) {
    out.objects.push(path);
    for (const [k, x] of Object.entries(v)) {
      out.values.push([...path, k]);
      positions(x, [...path, k], out);
    }
  } else if (Array.isArray(v)) {
    v.forEach((x, i) => {
      out.values.push([...path, i]);
      positions(x, [...path, i], out);
    });
  }
  return out;
}

export function setAt(root: Record<string, unknown>, path: Seg[], value: unknown): Record<string, unknown> {
  let cur: any = root; // eslint-disable-line @typescript-eslint/no-explicit-any
  for (const s of path.slice(0, -1)) cur = cur[s];
  cur[path[path.length - 1]!] = structuredClone(value);
  return root;
}
