// The toy's reader: tokens.json, `{ value, modes: [{ combo, value }], when: [{ condition, combo?, value }] }`, values plain (hex, "16px", numbers, layer objects). A flat reader is this long.
import { scalar } from "../src/readers.ts";
import { covers, narrowest } from "../src/compare.ts";
import type { ReadEnv, ReadValue, TokenReader } from "../src/compare.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const fromToy = (kind: string, v: unknown): ReadValue | undefined => {
  if (v === null || v === undefined) return undefined;
  if (kind === "shadow" && Array.isArray(v)) return { type: "shadow", layers: v.map((l: R) => ({ inset: Boolean(l.inset), offsetX: l.offsetX, offsetY: l.offsetY, blur: l.blur, spread: l.spread, color: l.color })) };
  if (typeof v === "number") return { type: "number", value: v };
  if (typeof v !== "string") return { type: "opaque" };
  return scalar(kind, v);
};
export const readToy = (files: Readonly<Record<string, string | Uint8Array>>, env: ReadEnv): TokenReader => {
  const doc = JSON.parse(String(files["tokens.json"] ?? "{}")) as R;
  return {
    names: () => Object.keys(doc),
    name: (p) => (doc[p] === undefined ? undefined : p),
    value(p, combo) {
      const t = doc[p];
      if (!t) return undefined;
      const holds = (c: R | undefined): boolean => Object.entries(c ?? {}).every(([k, v]) => (combo[k] ?? env.modes[k]?.default) === v);
      const hit = (t.modes as R[] | undefined)?.find((m) => holds(m.combo));
      // at a width (env.when): the `when` entries whose width covers it and whose modes hold; more modes first, then the narrower; one with modes beats a mode value, which beats one with none
      const asked = env.when;
      const wide = asked === undefined ? undefined : ((t.when ?? []) as R[])
        .filter((w) => w.condition.kind === asked.kind && w.condition.name === (asked.kind === "container" ? asked.name : undefined) && covers(w.condition, asked) && holds(w.combo))
        .sort((a, b) => Object.keys(b.combo ?? {}).length - Object.keys(a.combo ?? {}).length || narrowest(a.condition, b.condition))[0];
      // the toy lists every combination, the defaults' too: a mode value is one only off the defaults
      const moded = hit !== undefined && Object.entries(hit.combo as R).some(([k, v]) => v !== env.modes[k]?.default);
      const won = wide !== undefined && (Object.keys(wide.combo ?? {}).length > 0 || !moded) ? wide.value : hit ? hit.value : t.value;
      return fromToy(env.kinds[p]!, won);
    },
  };
};
