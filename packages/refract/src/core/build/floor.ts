// The build summary's floor (ADR 0010 decision 1, Q1010): the maximum per browser over the instances that state one.
import type { AdapterFloor } from "../output/adapter.js";

/** The floor of a build: the maximum per browser, each line naming the feature that set it (a tie keeps the first instance); `features` is the union by name, in the order found. `undefined` for no floors. */
export function mergeFloors(floors: readonly AdapterFloor[]): AdapterFloor | undefined {
  const [first, ...rest] = floors;
  if (first === undefined) return undefined;
  const out: AdapterFloor = { chrome: first.chrome, safari: first.safari, firefox: first.firefox, by: { ...first.by }, features: first.features.map((f) => ({ ...f })) };
  for (const f of rest) {
    for (const b of ["chrome", "safari", "firefox"] as const)
      if (f[b] > out[b]) {
        out[b] = f[b];
        out.by[b] = f.by[b];
      }
    for (const x of f.features) if (!out.features.some((y) => y.name === x.name)) out.features.push({ ...x });
  }
  return out;
}

/** What is wrong with a floor an adapter returned, or `undefined`: three finite versions, the feature name for each, and the features list. */
export function floorProblem(f: unknown): string | undefined {
  const o = f as Record<string, unknown> | null;
  const by = o?.["by"] as Record<string, unknown> | undefined;
  const ok =
    typeof o === "object" && o !== null && typeof by === "object" && by !== null && Array.isArray(o["features"]) &&
    (["chrome", "safari", "firefox"] as const).every((b) => typeof o[b] === "number" && Number.isFinite(o[b]) && typeof by[b] === "string") &&
    (o["features"] as unknown[]).every((x) => typeof x === "object" && x !== null && typeof (x as { name?: unknown }).name === "string");
  return ok ? undefined : "floor() did not return { chrome, safari, firefox, by: { chrome, safari, firefox }, features: [{ name, chrome, safari, firefox }] }";
}
