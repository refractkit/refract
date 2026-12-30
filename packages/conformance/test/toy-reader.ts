// The toy's reader: tokens.json, `{ value, modes: [{ combo, value }], when: [{ condition, combo?, value }] }`, values plain (hex, "16px", numbers, layer objects). A flat reader is this long.
import { scalar } from "../src/readers.ts";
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
      // env.when: of the `when` entries that hold at this width and in these modes, the one naming the most modes, then the last; it beats the mode's value
      const asked = env.when;
      const at = asked?.min ?? 0;
      const wide = asked === undefined ? undefined : ((t.when ?? []) as R[])
        .filter((w) => (w.condition.min ?? 0) <= at && at < (w.condition.max ?? Infinity) && holds(w.combo))
        .reduce<R | undefined>((a, b) => (a !== undefined && Object.keys(a.combo ?? {}).length > Object.keys(b.combo ?? {}).length ? a : b), undefined);
      return fromToy(env.kinds[p]!, (wide ?? hit ?? t).value);
    },
  };
};
