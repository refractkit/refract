// Step 114 (M1.T3.S11): the colours' build reports, as `checks` of sort "build": the count of mapped colours (a note per model, the theme's and each brand's), the live-tree drift
// (a warning past 2.0 ΔE), the `contrast` near-tie (one note per token); and the audit runner, which `build()` never calls.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { BuildResult } from "../src/build";
import type { RefractConfig } from "../src/config";
import { runAudits, runChecks, valuesOf } from "../src/core/index";
import { createBuild, defineSubsystem, token } from "../src/core/index";
import type { Subsystem } from "../src/core/index";
import { SUBSYSTEMS } from "../src/subsystems/index";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const run = (theme: R): Promise<BuildResult> => build({ format: 2, ...theme } as never, NONE);
const by = (r: BuildResult, code: string) => r.messages.filter((m) => m.code === code);
const OUT = "oklch(0.7 0.4 150)"; // outside sRGB

describe("114. the mapped count", () => {
  it("one note for a theme with an out-of-sRGB seed and a ladder: the number, the places the map happened, the seed sentence", async () => {
    const r = await run({ colors: { brand: { base: OUT, ladder: { curve: "table" } }, ink: "#111111" } });
    const notes = by(r, "value.mapped-count");
    expect(notes).toHaveLength(1);
    const n = notes[0]!;
    expect(n).toMatchObject({ level: "note", path: "colors" });
    expect(n.problem).toMatch(/^12 of 13 colours had their chroma lowered to fit sRGB \(colors\.brand, /);
    expect(n.problem).toMatch(/ \(`refract check --list=mapped` to show\)$/); // the one command that shows them (ADR 0011 decision 10)
    expect(n.problem.replace("`refract check --list=mapped`", "")).not.toMatch(/--|ΔE/); // no other CLI flag, no jargon
    expect(n.fix).toBe("write the seed inside sRGB: its own warning gives the value to paste");
    const paths = n.sources!.map((s) => s.path);
    expect(paths).toContain("colors.brand"); // a mapped literal
    expect(paths.some((p) => /^colors\.brand\.\d+$/.test(p))).toBe(true); // a mapped chain end
    expect(paths).not.toContain("colors.ink");
  });

  it("the tokens that only read a mapped one are counted, not listed; no seed among the sources, no seed sentence", async () => {
    const r = await run({ colors: { brand: "#336699", chroma: { ref: "colors.brand", modifiers: [{ adjust: { c: 3 } }] }, soft: { ref: "colors.chroma", modifiers: [{ alpha: 0.5 }] } } });
    const [n] = by(r, "value.mapped-count");
    expect(n!.sources).toEqual([{ path: "colors.chroma" }]);
    expect(n!.problem).toMatch(/^2 of 3 colours had their chroma lowered to fit sRGB \(colors\.chroma\)/);
    expect(n!.fix).toBeUndefined();
  });

  it("no message when nothing was mapped", async () => {
    const r = await run({ colors: { ink: "#111111", soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } } });
    expect(by(r, "value.mapped-count")).toEqual([]);
  });

  it("a brand reports only what it adds to the theme's, with its own prefix in the text and the brand's tokens as sources", async () => {
    const r = await run({ colors: { brand: "#336699", tint: { ref: "colors.brand", modifiers: [{ alpha: 0.5 }] } }, brands: { neon: { colors: { brand: OUT } } } });
    const notes = by(r, "value.mapped-count");
    expect(notes).toHaveLength(1); // the theme maps nothing
    expect(notes[0]).toMatchObject({ path: "brands.neon.colors", sources: [{ path: "brands.neon.colors.brand" }] });
    expect(notes[0]!.problem).toBe("2 of 2 colours had their chroma lowered to fit sRGB (brands.neon.colors.brand); expected for a ladder's lightest and darkest steps (`refract check --list=mapped` to show)");
  });

  it("a brand that maps what the theme maps is silent", async () => {
    const r = await run({ colors: { brand: OUT, tint: { ref: "colors.brand", modifiers: [{ alpha: 0.5 }] } }, brands: { calm: { colors: { tint: { ref: "colors.brand", modifiers: [{ alpha: 0.2 }] } } } } });
    expect(by(r, "value.mapped-count").map((m) => m.path)).toEqual(["colors"]);
  });
});

describe("114. the live-tree drift", () => {
  const tree = (seed: string, ...children: [string, unknown[], string?][]) => ({ colors: { page: { base: seed, live: true }, ...Object.fromEntries(children.map(([name, modifiers, from]) => [name, { ref: from ?? "colors.page", modifiers }])) } });
  it("a seed outside sRGB and a shift: the browser reads the printed (mapped) seed and gets the model's value: no warning", async () => {
    expect(by(await run(tree("oklch(0.95 0.4 150)", ["kid", [{ shift: -30 }]])), "value.live-drift")).toEqual([]);
  });
  it("a function that asks for more chroma than sRGB holds: the browser clips each channel, the model lowers the chroma: one warning at the seed", async () => {
    const w = by(await run(tree("#336699", ["kid", [{ adjust: { c: 3 } }]])), "value.live-drift");
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ level: "warning", path: "colors.page", sources: [{ path: "colors.kid" }] });
    expect(w[0]!.problem).toMatch(/^a colour in this live seed's tree goes outside sRGB: the build lowers the chroma, the browser clips each channel, and they differ by up to \d+\.\d \(0 to 100 scale; worst colors\.kid\)$/);
    expect(w[0]!.fix).toBe("keep the results inside sRGB (lower the chroma the functions ask for), or drop live from the seed");
  });
  it("a child of the child drifts too: still one warning for the seed, both tokens in sources, the worst named", async () => {
    const w = by(await run(tree("#336699", ["kid", [{ adjust: { c: 3 } }]], ["grand", [{ adjust: { c: 2 } }], "colors.kid"])), "value.live-drift");
    expect(w).toHaveLength(1);
    expect(w[0]!.sources!.map((s) => s.path).sort()).toEqual(["colors.grand", "colors.kid"]);
    expect(w[0]!.problem).toContain("2 colours");
  });
  it("an alpha child, or a function that stays inside sRGB, never drifts", async () => {
    expect(by(await run(tree("#336699", ["kid", [{ alpha: 0.5 }]], ["tame", [{ adjust: { c: 0.5 } }]])), "value.live-drift")).toEqual([]);
  });
  it("every cell is checked: a drift only in the dark cell is found", async () => {
    const r = await run({ modes: { tone: { values: ["warm", "cool"], flip: false } }, colors: { page: { base: "#999999", modes: { tone: { cool: "#336699" } }, live: true }, kid: { ref: "colors.page", modifiers: [{ adjust: { c: 3 } }] } } });
    expect(by(r, "value.live-drift")).toHaveLength(1);
  });
  it("a brand reports a drift the theme does not have, and not the theme's own", async () => {
    const r = await run({ ...tree("#999999", ["kid", [{ adjust: { c: 3 } }]]), brands: { vivid: { colors: { page: "#336699" } } } });
    expect(by(r, "value.live-drift").map((m) => m.path)).toEqual(["brands.vivid.colors.page"]);
  });
});

describe("114. the contrast near-tie", () => {
  it("two near-tied candidates in a moded token: exactly one note, at the token", async () => {
    // #777 against white and black is near the middle: both candidates score about the same
    const r = await run({
      modes: { theme: ["light", "dark"] },
      colors: {
        page: { base: "#777777", modes: { theme: { dark: "#7a7a7a" } } },
        on: { ref: "colors.page", modifiers: [{ contrast: ["#ffffff", "#000000"] }] },
      },
    });
    const n = by(r, "value.contrast-near-tie");
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ level: "note", path: "colors.on" });
  });
  it("a clear pick says nothing", async () => {
    const r = await run({ colors: { page: "#111111", on: { ref: "colors.page", modifiers: [{ contrast: ["#ffffff", "#000000"] }] } } });
    expect(by(r, "value.contrast-near-tie")).toEqual([]);
  });
});

describe("114. the audit runner", () => {
  const log: string[] = [];
  const toy: Subsystem = defineSubsystem({
    key: "toy",
    schema: { a: token("number") },
    checks: {
      report: { sort: "build", run: () => (log.push("build"), []) },
      audit: { sort: "audit", run: (q: { model: { tokens: unknown[] }; values?: { mapped: ReadonlySet<string> } }) => (log.push(`audit ${q.model.tokens.length} ${q.values?.mapped.size ?? "none"}`), [{ code: "toy.audit", level: "note", path: "toy", problem: "an audit finding" }]) },
    },
  } as never) as Subsystem;
  it("runs the audits of the subsystems given, with the same query, and build() does not", async () => {
    log.length = 0;
    const r = await createBuild([toy])({ format: 2, toy: { a: 1 } } as never, NONE);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(log).toEqual(["build"]); // the build report ran in the build; the audit did not
    const model = { version: "test", context: {} as never, tokens: [], rules: [] };
    log.length = 0;
    expect(runChecks([toy], model, undefined)).toEqual([]);
    expect(log).toEqual(["build"]);
    log.length = 0;
    const found = runAudits([toy], model, undefined);
    expect(log).toEqual(["audit 0 none"]);
    expect(found).toHaveLength(1);
    expect(found[0]!.problem).toBe("an audit finding");
  });
  it("an audit run outside build() on the result of a build sees the build's values", async () => {
    log.length = 0;
    const r = await createBuild([...SUBSYSTEMS, toy])({ format: 2, colors: { brand: OUT }, toy: { a: 1 } } as never, NONE);
    const values = valuesOf(r.model!);
    expect(values?.mapped.has("colors.brand")).toBe(true);
    log.length = 0;
    runAudits([toy], r.model!, values);
    expect(log).toEqual(["audit 2 1"]);
  });
  it("the shipped subsystems register no audit yet", () => {
    for (const s of SUBSYSTEMS) for (const c of Object.values(s.checks ?? {})) expect(c.sort).toBe("build");
  });
});
