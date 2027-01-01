// Fix round 1 of step 264e: a scoped child (route island or mode) built from the parent's config. The ADR lines each test quotes are the rule it holds.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { BuildResult } from "../src/build";
import type { RefractConfig } from "../src/config";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const parent: R = {
  format: 2,
  breakpoints: { md: 768 },
  colors: { ink: "#111111", paper: "#ffffff" },
  components: { box: { parts: { root: { css: { color: "#111111" } } }, axes: { size: { sm: { css: { padding: 2 } } } } } },
  globals: { themeSurface: { color: "#111111", background: "#ffffff" } },
};
const ROUTES = ["island", "mode"] as const;
/** The parent builds the scoped child named `kid`, as the CLI does (the child is a `themes` entry with a route). */
const withChild = (route: "island" | "mode", own: R, config: R = {}): Promise<BuildResult> => {
  const kid = { format: 2, extends: parent, ...own };
  return build(parent as never, { prefix: "df", adapters: [], themes: [{ name: "main", theme: parent }, { name: "kid", theme: kid, route, ...(route === "mode" && { selector: ".kid" }) }], ...config } as unknown as RefractConfig, { theme: "main" } as never);
};
const found = (r: BuildResult, code: string) => r.messages.filter((m) => m.code === code);

describe("C1: a scoped child's rule changes reach the model (ADR 0001 decision 9, ADR 0010 decision 8; step 213)", () => {
  const own = { components: { box: { parts: { root: { css: { color: "#222222" } } } } } };
  for (const route of ROUTES)
    it(`${route}: a changed component says nothing but what the route's print costs`, async () => {
      const r = await withChild(route, own);
      expect(r.messages.filter((m) => m.level !== "note")).toEqual([]);
      expect(found(r, "build.not-yet")).toEqual([]);
      expect(found(r, "build.scope-empty")).toEqual([]);
    });
  for (const route of ROUTES)
    it(`${route}: an entry for a condition the part doesn't have is refused; an accessibility entry and the utility list are a warning, and the parent's stay`, async () => {
      const r = await withChild(route, { components: { box: { parts: { root: { when: [{ if: { at: "md" }, css: { margin: 3 } }, { if: { env: "forced-colors" }, css: { margin: 4 } }] } } } }, utilities: { layout: true } });
      const m = found(r, "merge.scoped-structure");
      expect(r.messages.filter((x) => x.level === "error" && x.code !== "merge.scoped-structure")).toEqual([]);
      expect(m.map((x) => x.path).sort()).toEqual(["components.box.parts.root.when[0]"]);
      const shared = found(r, "merge.scoped-shared");
      expect(shared.map((x) => [x.path, x.level]).sort()).toEqual([["components.box.parts.root.when[1]", "warning"], ["utilities", "warning"]]);
      expect(m.every((x) => x.level === "error" && x.theme === "kid" && x.fix?.includes("unscoped child"))).toBe(true);
    });
  it("an island that removes a declaration is refused, with what to write; a brand-mode child may", async () => {
    const gone = { components: { box: { parts: { root: { css: { color: null } } } } } };
    const m = found(await withChild("island", gone), "merge.scoped-structure");
    expect(m).toHaveLength(1);
    expect(m[0]!.problem).toContain("removes color from box.root");
    expect(m[0]!.fix).toContain("write the value color should have there");
    expect(found(await withChild("mode", gone), "merge.scoped-structure")).toEqual([]);
  });
  it("a brand that adds a longhand beside the parent's shorthand is refused: the theme's own padding would change", async () => {
    const m = found(await withChild("mode", { components: { box: { axes: { size: { sm: { css: { paddingLeft: 9 } } } } } } }), "merge.scoped-structure");
    expect(m).toHaveLength(1);
    expect(m[0]!.problem).toContain("hides padding");
    expect(m[0]!.fix).toContain("write paddingLeft at size=sm in the parent too");
  });
});

describe("C3: a route child writing breakpoints, rootSize or queryUnit is refused as a brand is (ADR 0003 decision 7, ADR 0002 decision 12)", () => {
  for (const route of ROUTES)
    for (const own of [{ breakpoints: { md: 800 } }, { rootSize: 10 }, { queryUnit: "em" }])
      it(`${route}: ${Object.keys(own)[0]} is merge.scoped-structure at the key`, async () => {
        const r = await withChild(route, { colors: { ink: "#222222" }, ...own });
        const m = found(r, "merge.scoped-structure").filter((x) => x.path === Object.keys(own)[0]);
        expect(m).toHaveLength(1);
        expect(m[0]!.level).toBe("error");
        expect(m[0]!.fix).toContain("white-label");
      });
});

describe("C4: a route child adding a component, a part, an axis or an axis value is refused (ADR 0005 line 606: scopes may change rules but never add parts or axes; ADR 0003 line 652)", () => {
  for (const route of ROUTES) {
    it(`${route}: a new component, part, axis and axis value, each at its path`, async () => {
      const r = await withChild(route, {
        components: { box: { parts: { icon: { css: { margin: 1 } } }, axes: { size: { lg: { css: { padding: 6 } } }, tone: { a: { css: { margin: 1 } } } } }, badge: { css: { margin: 1 } } },
      });
      const paths = found(r, "merge.scoped-structure").map((m) => m.path).sort();
      expect(paths).toEqual(["components.badge", "components.box.axes.size.lg", "components.box.axes.tone", "components.box.axes.tone.a", "components.box.parts.icon"].sort());
    });
    it(`${route}: a changed declaration of an existing part is not an addition`, async () => {
      const r = await withChild(route, { components: { box: { parts: { root: { css: { color: "#222222" } } } } } });
      expect(found(r, "merge.scoped-structure")).toEqual([]);
    });
  }
});

describe("C5: additions: error and the additions note also cover new containers, modes and states (ADR 0002 lines 703-706, Q463, Q469)", () => {
  const base: R = { format: 2, colors: { ink: "#111111" }, modes: { tone: ["a", "b"] }, states: { busy: [{ aria: "busy" }] }, containers: { $sizes: { sm: 280 }, card: {} } };
  const child = (own: R): R => ({ format: 2, extends: base, ...own });
  const cases: [string, R, string][] = [
    ["a mode", { modes: { dens: ["x", "y"] } }, "modes.dens"],
    ["a state", { states: { fresh: [{ data: "fresh" }] } }, "states.fresh"],
    ["a container", { containers: { panel: {} } }, "containers.panel"],
  ];
  for (const [what, own, path] of cases) {
    it(`${what}: an error under additions: "error", at ${path}`, async () => {
      const r = await build(child(own) as never, { prefix: "df", adapters: [], additions: "error" } as unknown as RefractConfig);
      const m = found(r, "merge.addition");
      expect(m.map((x) => [x.level, x.path])).toEqual([["error", path]]);
    });
    it(`${what}: counted in the merge.additions note by default`, async () => {
      const r = await build(child(own) as never, { prefix: "df", adapters: [] } as unknown as RefractConfig);
      expect(found(r, "merge.additions").map((x) => x.problem)).toEqual([expect.stringContaining(path)]);
      expect(r.messages.filter((x) => x.level === "error")).toEqual([]);
    });
  }
  it("a change to an existing mode, state or container is not an addition", async () => {
    const r = await build(child({ states: { busy: [{ data: "working" }] } }) as never, { prefix: "df", adapters: [], additions: "error" } as unknown as RefractConfig);
    expect(found(r, "merge.addition")).toEqual([]);
  });
});

describe("round 2: removals, names the parent lacks, and the child's file (ADR 0005 lines 606-609)", () => {
  for (const route of ROUTES) {
    it(`${route}: removing a part or an axis value is refused like adding one (S1)`, async () => {
      const rich: R = { ...parent, components: { box: { parts: { root: { css: { color: "#111111" } }, icon: { css: { margin: 1 } } }, axes: { size: { sm: { css: { padding: 2 } }, md: { css: { padding: 3 } } } } } } };
      const kid = { format: 2, extends: rich, components: { box: { parts: { icon: null }, axes: { size: { sm: null } } } } };
      const r = await build(rich as never, { prefix: "df", adapters: [], themes: [{ name: "main", theme: rich }, { name: "kid", theme: kid, route, ...(route === "mode" && { selector: ".kid" }) }] } as unknown as RefractConfig, { theme: "main" } as never);
      const paths = found(r, "merge.scoped-structure").map((m) => m.path);
      expect(paths).toContain("components.box.parts.icon");
      expect(paths).toContain("components.box.axes.size.sm");
      expect(found(r, "merge.scoped-structure").every((m) => m.problem.includes("removes"))).toBe(true);
    });
    it(`${route}: a component the parent lacks is refused once, and its rules are not reported too (S2)`, async () => {
      const r = await withChild(route, { components: { box: { parts: { root: { css: { color: "#222222" } } } }, badge: { css: { margin: 1 } } } });
      expect(found(r, "merge.scoped-structure").map((m) => m.path)).toEqual(["components.badge"]);
    });
  }
  it("a changed `sets` is refused on both routes, and an island that only asks for what it can't have is not called empty", async () => {
    const theme = { format: 2, modes: { tone: { values: ["a", "b"], default: "a" } }, components: { box: { sets: { tone: "a" }, css: { color: "#111111", padding: 4 } } } };
    for (const route of ["island", "mode"]) {
      const r = await build(theme as never, { prefix: "df", adapters: [], themes: [{ name: "main", theme }, { name: "kid", theme: { format: 2, extends: theme, components: { box: { sets: { tone: "b" } } } }, route }] } as never, { theme: "main" } as never);
      expect(r.messages.filter((m) => m.level === "error").map((m) => [m.code, m.problem.includes("changes the mode box.root sets")]), route).toEqual([["merge.scoped-structure", true]]);
      expect(r.messages.some((m) => m.code === "build.scope-empty")).toBe(false);
    }
  });
  it("what a brand removes: one value below stands in, more than one is refused with the place and the condition as a theme writes it", async () => {
    const parentOf = { format: 2, components: { box: { css: { padding: 4, color: "#111111" }, states: { hover: { css: { paddingLeft: 9, color: "#222222" } }, active: { css: { padding: 7 } } } } } };
    const say = async (css: object) => {
      const kid = { format: 2, extends: parentOf, components: { box: { states: { hover: { css } } } } };
      const r = await build(parentOf as never, { prefix: "df", adapters: [], themes: [{ name: "main", theme: parentOf }, { name: "kid", theme: kid, route: "mode" }] } as never, { theme: "main" } as never);
      return r.messages.filter((m) => m.level === "error");
    };
    expect(await say({ color: null })).toEqual([]);
    // `active` is above `hover`: it doesn't stand in the way
    expect(await say({ paddingLeft: null })).toEqual([]);
    const two = { format: 2, components: { box: { css: { padding: 4 }, axes: { kind: { soft: { css: { paddingLeft: 9 } } } } } } };
    const kid = { format: 2, extends: two, components: { box: { axes: { kind: { soft: { css: { paddingLeft: null } } } } } } };
    for (const [route, why] of [["mode", "other rules of the part set it there too"], ["island", "the parent's value would come back"]] as const) {
      const r = await build(two as never, { prefix: "df", adapters: [], themes: [{ name: "main", theme: two }, { name: "kid", theme: kid, route }] } as never, { theme: "main" } as never);
      const found = r.messages.filter((m) => m.level === "error");
      expect(found.map((m) => m.path), route).toEqual([route === "mode" ? "brands.kid.components.box.axes.kind.soft.css.paddingLeft" : "components.box.axes.kind.soft.css.paddingLeft"].map((p) => p.replace("brands.kid.", "")));
      expect(found[0]!.problem).toContain("removes paddingLeft from box.root for kind=soft");
      expect(found[0]!.problem).toContain(why);
    }
  });
  it("the new messages name the child's own file (S3)", async () => {
    const kid = { format: 2, extends: parent, breakpoints: { md: 800 }, components: { box: { axes: { size: { lg: { css: { padding: 6 } } } } } } };
    const calm = { format: 2, extends: parent, components: { box: { parts: { root: { css: { color: null } } } } } };
    const cfg = { prefix: "df", adapters: [], themes: [{ name: "main", theme: parent }, { name: "kid", theme: "./kid.ts", route: "island" }] } as unknown as RefractConfig;
    const r = await build(parent as never, cfg, { theme: "main", scoped: { kid: { raw: kid, file: "kid.ts" } }, file: "theme.ts" } as never);
    const m = r.messages.filter((x) => x.code === "merge.scoped-structure");
    expect(m.length).toBeGreaterThan(0);
    for (const x of m) expect(x.file, x.path).toBe("kid.ts");
    const r2 = await build(parent as never, cfg, { theme: "main", scoped: { kid: { raw: calm, file: "kid.ts" } }, file: "theme.ts" } as never);
    const w = r2.messages.filter((x) => x.code === "merge.scoped-structure");
    expect(w.map((x) => x.file)).toEqual(["kid.ts"]);
  });
});
