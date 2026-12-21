// The report behind `checksReport` (step 195, Q1093): `checks` with the token each colour was read from and the pairings core could not measure. Its own module so the build, which reads `checks` for adapters, does not carry it.
// The rows are `checks`' own (same contexts, same crossing of a non-root part with its root's paint variants); each row's two colours are read again with the token reader.
import type { ThemeModel } from "../model/types.js";
import { backgroundOf, parts } from "./library.js";
import { contexts, resolve } from "./resolve.js";
import type { Resolved, Scoped } from "./resolve.js";
import { checksOf } from "./checks.js";
import type { ColourCheck, Skipped } from "./checks.js";

/** The token a winner reads, with the mode cell it was read in: the token's own modes only. A component variable that reads a token is followed. */
export function tokenOf(model: ThemeModel, w: Scoped, vars: (path: string) => Scoped | undefined, depth = 0): Resolved["token"] {
  const e = w.expr;
  if (e.kind === "ref") {
    const vary = model.tokens.find((t) => t.path === e.path)?.vary ?? [];
    return { path: e.path, when: Object.fromEntries(vary.filter((m) => m in w.modes).map((m) => [m, w.modes[m]!])) };
  }
  if (e.kind === "local" && depth < 16) {
    const x = vars(e.path);
    return x === undefined ? undefined : tokenOf(model, x, vars, depth + 1);
  }
  return undefined;
}

/** `checks`, with the token of each colour and the pairings it could not measure (Q1093): `{ rows, skipped }`. */
export const checksReport = (model: ThemeModel): { rows: ColourCheck[]; skipped: Skipped[] } => {
  const skipped: Skipped[] = [];
  const told = new Set<string>();
  // the same context can be crossed with several of its root's variants: each unmeasurable pairing is listed once
  const skip = (s: Skipped): void => {
    const key = JSON.stringify([s.part, s.context, s.reason]);
    if (!told.has(key)) { told.add(key); skipped.push(s); }
  };
  const rows = parts(model).flatMap((p) => checksOf(model, p, contexts(model, p), skip)).map((r): ColourCheck => {
    const text = resolve(model, r.part, r.context, tokenOf).find((x) => x.property === "color")?.token;
    const layers = backgroundOf(model, r.part, r.context, tokenOf);
    const background = layers[layers.length - 1]?.winner.token;
    return { ...r, text: { ...r.text, ...(text !== undefined && { token: text }) }, background: { ...r.background, ...(background !== undefined && { token: background }) } };
  });
  return { rows, skipped };
};
