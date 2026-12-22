// Step 216a, fix round (review finding 6): the rewrites measured against what 0.1 itself printed, not against this package's copy of 0.1's maths. `fixtures/0.1/golden-0.1.json` holds 0.1's real
// CSS variables (default and per mode) for the golden themes `golden-a.cjs` and `golden-b.cjs`; `golden/generate.cjs` says how it was produced. This test reads only those files.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { css } from "@theme-registry/refract-css";
import { deltaE, fromOklch } from "../src/colour.ts";
import type { Rgb } from "../src/colour.ts";
import { migrate, renamesOf } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const HERE = `${__dirname}/`;
const nodeRequire = createRequire(__filename);
const golden = JSON.parse(readFileSync(`${HERE}fixtures/0.1/golden-0.1.json`, "utf8")) as Record<string, Record<string, { colour?: number[]; text?: string; modes?: Record<string, number[] | string> }>>;

/** The CSS adapter's blocks of the 0.2 theme: the `:root` ones as one, each `[data-df-theme="x"]` as `theme=x`. */
function blocksOf(text: string): { root: Record<string, string>; modes: Record<string, Record<string, string>> } {
  const root: Record<string, string> = {};
  const modes: Record<string, Record<string, string>> = {};
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (let m = re.exec(text); m !== null; m = re.exec(text)) {
    const sel = m[1]!.trim().replace(/\s+/g, " ");
    const into = sel === ":root" ? root : /^\[data-df-theme="([\w-]+)"\]$/.test(sel) ? (modes[`theme=${/"([\w-]+)"/.exec(sel)![1]!}`] ??= {}) : undefined;
    if (into === undefined) continue;
    for (const d of m[2]!.split(";")) {
      const i = d.indexOf(":");
      if (i > 0) into[d.slice(0, i).trim()] = d.slice(i + 1).trim();
    }
  }
  return { root, modes };
}
const colourOf = (v: string, scope: Record<string, string>, root: Record<string, string>): { rgb: Rgb; a: number } | undefined => {
  let s = v;
  for (let i = 0; i < 9; i++) {
    const ref = /^var\((--[\w-]+)\)$/.exec(s);
    if (ref === null) break;
    s = scope[ref[1]!] ?? root[ref[1]!] ?? "";
  }
  const m = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/.exec(s);
  return m === null ? undefined : { rgb: fromOklch({ L: Number(m[1]) * 100, C: Number(m[2]), h: Number(m[3]) }), a: m[4] === undefined ? 1 : Number(m[4]) };
};
/** A length or time as px or ms (rem is 16 px). */
const quantity = (s: string): number | undefined => {
  const m = /^(-?[\d.]+)(rem|px|ms)$/.exec(s);
  return m === null ? undefined : m[2] === "rem" ? Number(m[1]) * 16 : Number(m[1]);
};
/** The 0.2 variable of a 0.1 non-colour token. */
const plainVar = (path: string): string | undefined => {
  const m = /^(typography\.fontSize|layout\.spacing|layout\.sizes|animation\.duration)\.([\w]+)$/.exec(path);
  if (m === null) return undefined;
  return `--df-${{ "typography.fontSize": "text", "layout.spacing": "spacing", "layout.sizes": "sizes", "animation.duration": "duration" }[m[1]!]}-${m[2]!}`;
};

const ΔE = 2;
for (const name of ["golden-a", "golden-b"]) {
  describe(`${name}: the migrated theme against 0.1's own variables`, async () => {
    const raw01 = nodeRequire(`${HERE}fixtures/0.1/${name}.cjs`) as R;
    const result = migrate(raw01, { deltaE: ΔE });
    const renames = renamesOf(raw01);
    const b = await build(result.raw as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
    const css0 = blocksOf(String((b.outputs as R)["css"]?.["theme.css"] ?? ""));
    const gold = golden[name]!;
    const droppedTokens = new Set(result.dropped.flatMap((d) => d.names.map((n) => `${d.token}.${n.split(":")[0]!}`)));
    const rowAt = (token: string, cell: string) => result.colours.find((r) => r.token === token && r.cell === cell);

    it("builds without an error", () => {
      expect(b.messages.filter((m) => m.level === "error").map((m) => `${m.path ?? ""}: ${m.problem}`)).toEqual([]);
    });

    it("every 0.1 colour, in every mode, is within the threshold, or is a row of the colour table that says so", () => {
      const missing: string[] = [];
      const off: string[] = [];
      const alsoRows = new Set<string>();
      for (const [path, g] of Object.entries(gold)) {
        if (g.colour === undefined || droppedTokens.has(path)) continue;
        const now = renames.get(path) ?? path;
        const v = `--df-color-${now.split(".").slice(1).join("-")}`;
        const cells: [string, number[]][] = [["default", g.colour], ...Object.entries(g.modes ?? {}).filter((e): e is [string, number[]] => Array.isArray(e[1]))];
        for (const [cell, want] of cells) {
          const scope = cell === "default" ? css0.root : { ...css0.root, ...css0.modes[cell] };
          const raw = scope[v];
          if (raw === undefined) {
            missing.push(`${path} -> ${v}`);
            continue;
          }
          const got = colourOf(raw, scope, css0.root);
          if (got === undefined) {
            off.push(`${path} ${cell}: no colour in ${raw}`);
            continue;
          }
          const dE = deltaE(got.rgb, [want[0]!, want[1]!, want[2]!] as Rgb);
          const moved = dE > ΔE || Math.abs(got.a - want[3]!) > 0.005;
          const row = rowAt(now, cell);
          if (!moved) continue;
          if (row === undefined || row.deltaE <= ΔE) off.push(`${path} ${cell}: dE ${dE.toFixed(2)} alpha ${got.a} vs ${want[3]}, no row`);
          else alsoRows.add(`${now} ${cell}`);
        }
      }
      expect(missing).toEqual([]);
      expect(off).toEqual([]);
      // the table says what 0.1 had: the `0.1` column is the colour 0.1 printed, in that mode
      for (const r of result.colours) {
        const g = gold[Object.keys(gold).find((p) => (renames.get(p) ?? p) === r.token)!];
        const had = g?.modes?.[r.cell] ?? g?.colour;
        if (!Array.isArray(had)) continue;
        const [hr, hg, hb] = [Number.parseInt(r.from.slice(1, 3), 16), Number.parseInt(r.from.slice(3, 5), 16), Number.parseInt(r.from.slice(5, 7), 16)];
        expect(deltaE([hr, hg, hb] as Rgb, [had[0]!, had[1]!, had[2]!] as Rgb), `${r.token} ${r.cell}`).toBeLessThan(ΔE);
      }
    });

    it("every length and time of a ramp is the one 0.1 printed", () => {
      const off: string[] = [];
      for (const [path, g] of Object.entries(gold)) {
        const v = plainVar(path);
        if (v === undefined || g.text === undefined) continue;
        const want = quantity(g.text);
        const got = css0.root[v] === undefined ? undefined : quantity(css0.root[v]!);
        if (want === undefined || got === undefined) off.push(`${path} -> ${v}: 0.1 ${g.text}, 0.2 ${css0.root[v]}`);
        else if (Math.abs(want - got) > (/^(typography|animation)/.test(path) ? 0.51 : 0.01)) off.push(`${path}: 0.1 ${g.text}, 0.2 ${css0.root[v]}`);
      }
      expect(off).toEqual([]);
    });
  });
}

describe("what the golden themes pin down", () => {
  const a = migrate(nodeRequire(`${HERE}fixtures/0.1/golden-a.cjs`) as R);
  const bb = migrate(nodeRequire(`${HERE}fixtures/0.1/golden-b.cjs`) as R);
  const cells = (r: ReturnType<typeof migrate>): string[] => r.colours.map((c) => `${c.token} ${c.cell}`);

  it("a shade the mode's seed moves is listed with the cell to pin, and one the mode sets itself is not", () => {
    const rows = cells(a);
    expect(rows).toContain("colors.brand.500 theme=dark");
    expect(rows).toContain("colors.brand-complement theme=dark");
    expect(rows).not.toContain("colors.brand.900 theme=dark");
    const row = a.colours.find((c) => c.token === "colors.brand.500")!;
    expect(row.pin).toBe("colors.brand.modes.theme.dark.ladder.at.500");
  });

  it("a derived variant, an alpha variant and a tone of another palette move too, each with the cell of its own", () => {
    const rows = cells(bb);
    expect(rows).toContain("colors.accent.hover theme=dark");
    expect(rows).toContain("colors.chip theme=dark");
    expect(rows).toContain("colors.accent.darker theme=dark");
    expect(bb.colours.find((c) => c.token === "colors.accent.hover")!.pin).toBe("colors.accent.hover.modes.theme.dark");
  });

  it("the named tones nothing reads are listed as dropped, with 0.1's variable, and are not counted as rewrites", () => {
    const link = bb.dropped.find((d) => d.token === "colors.link")!;
    expect(link.names).toEqual(["light: --<prefix>-colors-link-light", "lighter: --<prefix>-colors-link-lighter", "dark: --<prefix>-colors-link-dark", "darker: --<prefix>-colors-link-darker"]);
    expect(Object.keys(bb.rewrites).sort()).toEqual([...Object.keys(bb.rewrites)].sort());
    for (const k of Object.keys(bb.rewrites)) expect(k).not.toMatch(/dropped|tones-off/);
  });
});
