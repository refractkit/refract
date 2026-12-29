// The toy's reader: tokens.json, `{ value, modes: [{ combo, value }] }`, values plain (hex, "16px", numbers, layer objects). A flat reader is this long.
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
      const hit = (t.modes as R[] | undefined)?.find((m) => Object.entries(m.combo).every(([k, v]) => (combo[k] ?? env.modes[k]?.default) === v));
      return fromToy(env.kinds[p]!, hit ? hit.value : t.value);
    },
  };
};
