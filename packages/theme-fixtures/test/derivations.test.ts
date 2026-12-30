import { readFileSync } from "node:fs";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { golden } from "../src/index.ts";
import { declared, refsOf, textAt, textsOf } from "../src/token-text.ts";
import theme from "../golden/theme/theme.ts";

// M1.T0.S10 (62b): the data of the worked example's `derivations.js` (ADR 0008 decision 6), checked against the
// printed `theme.css` it is traced to: the data as the module prints it (`variable` comes from `names`, as the module fills it in).
interface Token {
  variable: string;
  form: "seed" | "value" | "expression";
  dep: string[];
  scale?: string;
  seed?: true;
  text: unknown;
}
interface Cell {
  modes?: Record<string, string>;
  value?: string;
}
interface Derivations {
  data: {
    prefix: string;
    layer: string;
    modes: Record<string, { attribute: string; values: string[]; default: string; bind?: Record<string, string> }>;
    scopes: Record<string, { attribute: string; value: string; depth: number }>;
    names: Record<string, string>;
    seeds: Record<string, { token: string | null; value?: unknown; px?: number; unit?: string | null }>;
    tokens: Record<string, Token>;
    resolved: Record<string, { fn: string; source: string; cells: Cell[] }>;
    ladders: Record<string, unknown>;
    scales: Record<string, { curve: string }>;
  };
  functions: string[];
}
const read = (...p: string[]) => readFileSync(golden(...p), "utf8");
const json = read("expected", "css-only", "derivations.json");
const { data, functions } = JSON.parse(json) as Derivations;
const printedKeys = Object.keys(data.tokens["colors.neutral"]!);
const held = Object.values(data.tokens).filter((t) => "variable" in t).length;
for (const [start, begin] of Object.entries(data.names)) for (const [p, t] of Object.entries(data.tokens)) if (`${p}.`.startsWith(`${start}.`)) t.variable ??= begin + p.slice(start.length).replace(/\./g, "-");

const layer = (css: string, name: string): postcss.AtRule =>
  postcss.parse(css).nodes.find((n): n is postcss.AtRule => n.type === "atrule" && n.name === "layer" && n.params === name)!;
const tokensLayer = layer(read("expected", "css-only", "theme.css"), "refract.tokens");
const EXCLUDED = /^--df-(theme-(light|dark)|tone-(neutral|accent|danger)|size-(sm|md|lg))$|^--df-_pad-/; // the mode toggles; `--df-sizes-control-md` is a layout.sizes token (Q1013)
const rootRule = tokensLayer.nodes!.find((n): n is postcss.Rule => n.type === "rule" && n.selector === ":root")!;
const rootVars = rootRule.nodes.filter((d): d is postcss.Declaration => d.type === "decl" && d.prop.startsWith("--") && !EXCLUDED.test(d.prop));

const kebabOf = (segment: string) => segment.replace(/[A-Z]/g, (c, i: number) => (i === 0 ? "" : "-") + c.toLowerCase());
// ADR 0010 decision 6 (Q1013): a token's variable is `--<prefix>-<namespace>-<rest>`; the slots the worked example uses, spelled out here (the fixtures package reads no subsystem)
const NAMESPACES: Record<string, string> = {
  colors: "color", "typography.fontFamily": "font", "typography.fontSize": "text", "typography.fontWeight": "font-weight", "typography.lineHeight": "leading", "typography.letterSpacing": "tracking",
  "layout.spacing": "spacing", "layout.gutters": "gutter", "layout.sizes": "sizes", "layout.aspectRatio": "aspect", "borders.width": "border-width", "borders.radius": "radius",
  "effects.shadow": "shadow", "effects.opacity": "opacity", "effects.blur": "blur", "effects.zIndex": "z", "animation.duration": "duration", "animation.easing": "ease",
};
const variableOf = (path: string) => {
  const slot = Object.keys(NAMESPACES).filter((k) => path === k || path.startsWith(`${k}.`)).sort((a, b) => b.length - a.length)[0];
  if (slot === undefined) return `--${data.prefix}-${path.split(".").map(kebabOf).join("-")}`;
  return `--${[data.prefix, NAMESPACES[slot], ...path.slice(slot.length + 1).split(".").filter(Boolean).map(kebabOf)].filter(Boolean).join("-")}`;
};
const attr = (mode: string) => data.modes[mode]!.attribute;
/** Every token-variable declaration of the printed layer: `${selector} | ${variable} | ${text}`. */
const printedDecls = (): string[] => {
  const known = new Set(rootVars.map((d) => d.prop));
  const out: string[] = [];
  const walk = (rule: postcss.Rule, prefix: string) => {
    for (const d of rule.nodes) if (d.type === "decl" && known.has(d.prop)) out.push(`${prefix}${rule.selector} | ${d.prop} | ${d.value}`);
  };
  for (const n of tokensLayer.nodes!) {
    if (n.type === "rule") walk(n, "");
    else if (n.type === "atrule" && n.name === "media") for (const r of n.nodes ?? []) if (r.type === "rule") walk(r, `@media ${n.params} `);
  }
  return out;
};
/** The modes whose blocks declare a token: those it depends on, and those a token it reads does (the browser reads a `var()` where it is declared). */
const blocksOf = (t: Token): string[] => {
  const read = new Set([t]);
  for (const x of read) for (const p of refsOf(data, x)) read.add(data.tokens[p]!);
  return Object.keys(data.modes).filter((m) => [...read].some((x) => x.dep.includes(m)));
};
/** The same from a token's `text`: the root's, one in each value's block of those modes, and one under the media query that binds a value. */
const jsonDecls = (): string[] =>
  Object.values(data.tokens).flatMap((t) => [
    `:root | ${t.variable} | ${textAt(t)}`,
    ...blocksOf(t).flatMap((m) =>
      data.modes[m]!.values.flatMap((v) => {
        const said = `${t.variable} | ${declared(data, t, { [m]: v })}`, bind = data.modes[m]!.bind?.[v];
        return [`[${attr(m)}="${v}"] | ${said}`, ...(bind === undefined ? [] : [`@media ${bind} :root:not(:where([${attr(m)}])) | ${said}`])];
      }),
    ),
  ]);

describe("derivations golden: files", () => {
  it("is the same data in css-only/ and full/", () => {
    expect(read("expected", "full", "derivations.json")).toBe(json);
  });
  it.each(["css-only", "full"])("%s/package.json exports ./derivations", (v) => {
    const pkg = JSON.parse(read("expected", v, "package.json")) as { exports: Record<string, unknown> };
    expect(pkg.exports["./derivations"]).toBe("./derivations.js");
    const keys = Object.keys(pkg.exports);
    expect(keys.indexOf("./derivations")).toBe(keys.indexOf("./components/*") + 1);
  });
  it("has the top-level keys of P10, in order", () => {
    expect(Object.keys(data)).toEqual(["prefix", "layer", "rootSize", "modes", "scopes", "seeds", "names", "tokens", "resolved", "ladders", "scales"]);
  });
});

describe("derivations golden: tokens", () => {
  it("holds no variable: `names` gives it", () => {
    expect(held).toBe(0);
  });
  it("lists exactly the token variables of the :root rule (P3), in order", () => {
    expect(Object.values(data.tokens).map((t) => t.variable)).toEqual(rootVars.map((d) => d.prop));
  });
  it("names each variable `--df-` plus the path with `.` as `-`, each segment kebab (Q753)", () => {
    for (const [path, t] of Object.entries(data.tokens)) expect(t.variable, path).toBe(variableOf(path));
  });
  it("holds every printed token declaration, under the same selector and text, and no other", () => {
    const printed = printedDecls();
    expect(printed.length).toBeGreaterThan(200);
    expect([...jsonDecls()].sort()).toEqual([...printed].sort());
  });
});

describe("derivations golden: forms and references", () => {
  const keys = new Set(Object.keys(data.tokens));
  const seedTokens = new Set(Object.values(data.seeds).flatMap((s) => (s.token === null ? [] : [s.token])));
  it('is `form: "value"` exactly for the resolved colours and the scale steps', () => {
    const expected = new Set([...Object.keys(data.resolved), ...Object.entries(data.tokens).filter(([, t]) => t.scale).map(([p]) => p)]);
    expect(new Set(Object.entries(data.tokens).filter(([, t]) => t.form === "value").map(([p]) => p))).toEqual(expected);
  });
  it('is `form: "seed"` exactly for the tokens a seed names', () => {
    expect(new Set(Object.entries(data.tokens).filter(([, t]) => t.form === "seed").map(([p]) => p))).toEqual(seedTokens);
  });
  it("gives a seed or a value one text, with no variable in it", () => {
    for (const [p, t] of Object.entries(data.tokens)) if (t.form !== "expression") expect(typeof t.text === "string" && !t.text.includes("var("), p).toBe(true);
  });
  it("names only tokens in resolved, ladders and scales", () => {
    for (const p of Object.keys(data.resolved)) expect(keys.has(p), p).toBe(true);
    for (const p of Object.keys(data.ladders)) expect(keys.has(p), p).toBe(true);
    for (const p of Object.keys(data.scales)) expect(keys.has(p), p).toBe(true);
    for (const t of Object.values(data.tokens)) if (t.scale) expect(data.scales[t.scale], t.variable).toBeDefined();
    for (const [p, r] of Object.entries(data.resolved)) {
      expect(keys.has(r.source), `${p} source`).toBe(true);
      // each colour here follows from its source, and its token's text has the value
      for (const c of r.cells) expect(c.value, p).toBeUndefined();
    }
  });
});

describe("derivations golden: dep", () => {
  // dep(t) from the texts (ADR 0003 d4): the modes whose own blocks do not all print the same text.
  const depOf = (t: Token): string[] => t.dep.filter((m) => new Set(data.modes[m]!.values.map((v) => declared(data, t, { [m]: v }))).size > 1);
  it("equals the modes whose blocks give an alias a different text", () => {
    let aliases = 0;
    for (const [p, t] of Object.entries(data.tokens)) {
      const root = textAt(t);
      if (!/^var\(--df-[\w-]+\)$/.test(root)) continue;
      aliases++;
      expect(t.dep, p).toEqual(depOf(t));
    }
    expect(aliases).toBe(38);
  });
  it("is [] for effects.shadow.focus, [theme] for colors.focus, [] for accent.on", () => {
    expect(data.tokens["effects.shadow.focus"]!.dep).toEqual([]);
    expect(data.tokens["colors.focus"]!.dep).toEqual(["theme"]);
    expect(data.tokens["colors.accent.on"]!.dep).toEqual([]);
  });
  it("holds only mode names of the registry, in registry order", () => {
    const order = Object.keys(data.modes);
    for (const t of Object.values(data.tokens)) expect(t.dep).toEqual(order.filter((m) => t.dep.includes(m)));
  });
});

describe("derivations golden: dep against theme.ts", () => {
  type Obj = Record<string, unknown>;
  const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
  /** The modes of each token's own table in the raw theme: a token-form table (`border`, `control`) or a group's
   * mode-first table whose entry names children (`base` is the group's own token), spread to each child. */
  const ownModes = (): Map<string, Set<string>> => {
    const out = new Map<string, Set<string>>();
    const add = (p: string, m: string) => out.set(p, (out.get(p) ?? new Set()).add(m));
    const walk = (node: Obj, path: string) => {
      const modes = node.modes;
      if (isObj(modes) && path.includes(".")) {
        for (const [m, table] of Object.entries(modes)) {
          for (const entry of Object.values(table as Obj)) {
            if (isObj(entry) && !("ref" in entry)) for (const child of Object.keys(entry)) add(child === "base" ? path : `${path}.${child}`, m);
            else add(path, m);
          }
        }
      }
      for (const [k, child] of Object.entries(node)) if (k !== "modes" && isObj(child) && !("ref" in child) && path !== "") walk(child, `${path}.${k}`);
    };
    for (const domain of ["colors", "typography", "layout", "borders", "effects", "animation"]) {
      for (const [k, child] of Object.entries((theme as unknown as Obj)[domain] as Obj)) if (isObj(child) && !("ref" in child)) walk(child, `${domain}.${k}`);
    }
    return out;
  };
  it("is the token's own table modes plus the dep of every source it reads by value, for all tokens", () => {
    const own = ownModes();
    const order = Object.keys(data.modes);
    const vary = (p: string): Set<string> => {
      const s = new Set<string>();
      const read = (q: string): void => { for (const d of data.tokens[q]!.dep) s.add(d); };
      if (data.resolved[p] !== undefined) read(data.resolved[p].source);
      return s;
    };
    expect(Object.keys(data.tokens)).toHaveLength(133);
    for (const [p, t] of Object.entries(data.tokens)) {
      const want = new Set([...(own.get(p) ?? []), ...vary(p)]);
      expect(t.dep, p).toEqual(order.filter((m) => want.has(m)));
    }
    expect(own.get("colors.focus")).toEqual(new Set(["theme"]));
    expect(own.get("colors.tone")).toEqual(new Set(["tone"]));
    expect(own.get("layout.sizes.control")).toEqual(new Set(["size"]));
    expect(own.get("colors.accent.subtle")).toEqual(new Set(["theme"]));
  });
});

describe("derivations golden: refs, units and seed back-links", () => {
  it("reads tokens and toggles only: every variable in an expression's text is one of them", () => {
    const toggles = Object.values(data.modes).flatMap((m) => (m as unknown as { toggles: [string, string][] }).toggles.map(([, name]) => name));
    const known = new Set([...toggles, ...Object.values(data.tokens).map((t) => t.variable)]);
    let n = 0;
    for (const [p, t] of Object.entries(data.tokens)) {
      if (t.form !== "expression") continue;
      expect(refsOf(data, t).length, p).toBeGreaterThan(0);
      for (const text of textsOf(t)) for (const m of text.matchAll(/var\((--[\w-]+)/g)) { n++; expect(known.has(m[1]!), `${p}: ${m[1]}`).toBe(true); }
    }
    expect(n).toBeGreaterThan(60);
  });
  it("gives every non-colour seed a unit, and value plus unit prints the token's root decl", () => {
    for (const [k, s] of Object.entries(data.seeds)) {
      if (k.startsWith("colors.")) {
        expect(s.unit, k).toBeUndefined();
        continue;
      }
      expect(s.unit, k).not.toBeUndefined();
      if (s.token === null) continue;
      const rootDecl = textAt(data.tokens[s.token]!);
      const px = s.px ?? s.value;
      const num = s.unit === "rem" ? (px as number) / 16 : px;
      expect(rootDecl, k).toBe(`${num}${s.unit ?? ""}`);
    }
    expect(data.seeds["typography.fontSize.base"]!.unit).toBe("rem");
    expect(data.seeds["animation.duration.base"]!.unit).toBe("ms");
    expect(data.seeds["layout.spacing.base"]!.unit).toBe("px");
    expect(data.seeds["typography.fontWeight.base"]!.unit).toBeNull();
  });
  it("sets `seed` on exactly the tokens some seed names", () => {
    const named = new Map(Object.entries(data.seeds).flatMap(([k, s]) => (s.token === null ? [] : [[s.token, k] as const])));
    for (const [p, t] of Object.entries(data.tokens)) {
      expect(t.seed, p).toBe(named.has(p) ? true : undefined);
    }
    expect(Object.keys(data.tokens).filter((p) => data.tokens[p]!.seed)).toHaveLength(named.size);
    expect(Object.keys(data.tokens).indexOf("colors.neutral")).toBeGreaterThanOrEqual(0);
    expect(printedKeys).toEqual(["form", "dep", "seed", "text"]);
  });
});

describe("derivations golden: functions", () => {
  it("is the fns of resolved, `scale.<curve>` of the scales, color.normalize and color.parse (a colour seed is read by retheme)", () => {
    const expected = new Set(["color.normalize", "color.parse", ...(Object.values(data.resolved).some((r) => r.fn === "ladder" && "label" in r && !("l" in r) && !("anchor" in r)) ? ["ladder.table"] : []), ...Object.values(data.resolved).map((r) => r.fn), ...Object.values(data.scales).map((s) => `scale.${s.curve}`)]);
    expect(new Set(functions)).toEqual(expected);
    expect(functions).toHaveLength(expected.size);
  });
});
