import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { golden } from "../src/index.ts";

// Step 67d: the claims the step-66/67 golden edits added, checked against the goldens themselves.
interface Manifest {
  structures: Record<string, unknown>;
  utilities: Record<string, unknown>;
  outputs: Record<string, { adapter: string; subpath: string; subpaths: string[] }>;
}
const readJson = <T>(...p: string[]): T => JSON.parse(readFileSync(golden(...p), "utf8")) as T;

// the six golden manifests
const SIX = [
  ["expected", "css-only"],
  ["expected", "css-components"],
  ["expected", "full"],
  ["extras", "expected"],
  ["structures", "expected"],
  ["harmony", "expected"],
] as const;

// ADR 0005 decision 2, in the order the manifest prints them
const TOP_LEVEL = [
  "manifest", "theme", "fonts", "modes", "breakpoints", "containers", "components", "elements", "scopes",
  "presets", "structures", "utilities", "tokens", "peers", "outputs",
];

describe("manifest keys", () => {
  // ADR 0005 d2 `outputs.<adapter>.subpaths`, ADR 0006 d3 (the keys core writes), Q532, Q536
  for (const variant of ["css-only", "css-components", "full"]) {
    it(`${variant}: outputs' subpaths plus core's keys equal the package.json exports keys (ADR 0005 d2, Q532)`, () => {
      const manifest = readJson<Manifest>("expected", variant, "manifest.json");
      const pkg = readJson<{ exports: Record<string, unknown> }>("expected", variant, "package.json");
      // core's keys; structures and utilities only when the theme has them (ADR 0006 d3 "when it is built")
      const core = [".", "./components/*", "./derivations", "./raw", "./manifest.json"];
      if (Object.keys(manifest.structures).length) core.push("./structures/*");
      if (Object.keys(manifest.utilities).length) core.push("./utilities/*");
      const all: string[] = [];
      for (const [name, o] of Object.entries(manifest.outputs)) {
        expect(o.subpaths.length, `${name} lists subpaths`).toBeGreaterThan(0);
        expect(o.subpaths[0], `${name}: main subpath first`).toBe(o.subpath);
        all.push(...o.subpaths);
      }
      expect(new Set(all).size, `a subpath in two outputs: ${all.join(", ")}`).toBe(all.length);
      for (const k of all) expect(core, `${k} is core's, not an output's`).not.toContain(k);
      expect([...all, ...core].sort()).toEqual(Object.keys(pkg.exports).sort());
    });
  }

  // ADR 0005 d2: "every top-level key always prints" (Q536, Q542)
  for (const dir of SIX) {
    it(`${dir.join("/")}: has the 15 top-level keys of ADR 0005 d2, in order, plus variables after tokens when there are any, none undefined (Q536, Q542)`, () => {
      const m = readJson<Record<string, unknown>>(...dir, "manifest.json");
      // `variables` (the non-token variables, Q1096) prints after `tokens` only when the theme has any: every other key always prints
      expect(Object.keys(m).filter((k) => k !== "variables")).toEqual(TOP_LEVEL);
      if ("variables" in m) expect(Object.keys(m).indexOf("variables")).toBe(TOP_LEVEL.indexOf("tokens") + 1);
      for (const k of TOP_LEVEL) expect(m[k], k).not.toBeUndefined();
    });
  }
});
