// The colours' harmony generator (A0002.9 "Harmony", ADR 0008 decision 3; M1.T3.S13): each member of the scheme is a palette of its own, `<source>-<member>`, the source's seed with the hue turned
// (`adjust(source, { h })`, mapped once by the evaluator: lightness and chroma held), taking the source's ladder (its plain-colour pins stay on the source, Q353). Members are derivations of the
// source, not values, so a mode, a child theme or a brand that changes the source changes them; a mode value of the source (or of the token it refers to) is a cell of the member, as for a ladder.
// A name another token prints too is core's uniqueness pass (C26); `harmonyClash` is the words it uses for a member.
import { isPlain } from "../../core/schema/index.js";
import { round } from "../../core/colour/text.js";
import { message } from "../../core/messages/index.js";
import type { Expr, Override, Token } from "../../core/model/types.js";
import type { GeneratorSeed, GeneratorSpec, HookContext } from "../../core/subsystem.js";
import { carriedLadder, HARMONY, ROTATIONS, seedColour } from "./ladder.js";

type Scheme = keyof typeof HARMONY;

/** The derivation of a member's value from an operand: the source's hue turned by `deg`. */
const turned = (operand: Expr, deg: number): Expr => ({ kind: "derive", fn: "adjust", args: [operand], params: { h: deg } });

const schemeOf = (data: unknown): Scheme | undefined => {
  const s = typeof data === "string" ? data : isPlain(data) ? Object.keys(data)[0] : undefined;
  return s !== undefined && s in ROTATIONS ? (s as Scheme) : undefined;
};
const namesOf = (data: unknown, scheme: Scheme): string[] => {
  const written = isPlain(data) ? (data[scheme] as unknown) : undefined;
  return ROTATIONS[scheme].map((r, i) => (Array.isArray(written) ? String(written[i] ?? r.name) : r.name));
};

/** The words of a printed-name clash a member is part of (Q507): an authored palette, a ladder step, or any other token printing the member's variable. */
export const harmonyClash: NonNullable<GeneratorSpec["clash"]> = (made, other, variable) => {
  const scheme = schemeOf(made.data) ?? "complement";
  const name = made.path.slice(made.seed.length + 1);
  const form = `harmony: { ${scheme}: [${namesOf(made.data, scheme).map(() => '"<name>"').join(", ")}] }`;
  const both = `both print ${variable}`;
  if (other.generatedBy === made.seed && other.path.startsWith(`${made.seed}.`))
    return { problem: `the ladder step ${other.path} and ${made.seed}'s harmony member ${name} (${made.path}) ${both}`, fix: `rename the member with the object form: ${form}, with a name that is not a ladder label` };
  if (other.generatedBy === undefined && other.path === made.path)
    return { problem: `${other.path} is an authored palette and the name of ${made.seed}'s harmony member ${name}: ${both}`, fix: `rename the member with the object form: ${form}, or rename the palette` };
  return { problem: `${other.path} and ${made.seed}'s harmony member ${name} (${made.path}) ${both}`, fix: `rename the member with the object form: ${form}, or rename the token` };
};

export function expandHarmony(data: unknown, seed: string, context: HookContext, from: GeneratorSeed): readonly Token[] {
  const scheme = schemeOf(data);
  if (scheme === undefined) return [];
  const rows = ROTATIONS[scheme];
  const names = namesOf(data, scheme);
  const where = `${seed}.harmony`;
  const ladder = from.token.generators?.find((g) => g.key === "ladder");

  // the cells of the source: its own mode values, then those of the token its seed refers to that it does not write itself (as the ladder reads them, Q663)
  const cells: Override[] = [...from.token.overrides];
  const seen = new Set(cells.map((c) => JSON.stringify(c.condition)));
  for (let e = from.token.value, depth = 0; e.kind === "ref" && depth < 16; depth++) {
    const t = from.lookup?.(e.path);
    if (!t) break;
    for (const o of t.overrides) {
      const key = JSON.stringify(o.condition);
      if (seen.has(key)) continue;
      seen.add(key);
      cells.push({ condition: o.condition, value: o.value, source: o.source });
    }
    e = t.value;
  }

  const sourceColour = seedColour(from.token.value, from);
  const carried = ladder && carriedLadder(ladder.data, sourceColour);
  const made: Token[] = [];
  rows.forEach((row, i) => {
    const path = `${seed}-${names[i]!}`;
    const own = ladder && { key: "ladder", data: carried, source: ladder.source };
    const overrides: Override[] = cells.map((c) => {
      const entry = ladder ? c.generators?.find((g) => g.key === "ladder") : undefined;
      // a mode cell turns the source as it is under that mode (a ref, read per mode and per brand), not the cell's value as written: a brand that re-seeds the source's dark value moves the member's
      // dark value too. A width or container cell keeps the value written there: a ref never reads a width entry.
      const width = c.condition.at !== undefined || c.condition.container !== undefined;
      return { condition: c.condition, value: turned(width ? c.value : { kind: "ref", path: seed }, row.deg), source: c.source, ...(entry && { generators: [{ key: "ladder", data: carriedLadder(entry.data), source: entry.source }] }) };
    });
    const token: Token = {
      path,
      kind: from.token.kind,
      value: turned({ kind: "ref", path: seed }, row.deg),
      overrides,
      extensions: { "com.refractkit.profile": { source: where } },
      ...(from.token.live && { live: true as const }),
      ...(own && { generators: [own] }),
      source: where,
      rawPath: where,
    };
    made.push(token);

    // a member the map lowers, in its base value or in a mode cell, is one note naming the member, the chroma asked and printed (each cell where it is) and the source's `harmony` setting (Q505, Q672)
    const lowered: string[] = [];
    const check = (asked: ReturnType<typeof seedColour>, got: ReturnType<typeof seedColour>, where_?: string): void => {
      if (asked && got && round(got.c, 4) < round(asked.c, 4)) lowered.push(where_ === undefined ? `${round(asked.c, 4)} → ${round(got.c, 4)}` : `${where_}: ${round(asked.c, 4)} → ${round(got.c, 4)}`);
    };
    check(sourceColour, seedColour(token.value, from));
    for (const o of overrides) {
      check(sourceOfCell(o.value, from, o.condition), seedColour(o.value, from, 0, o.condition), o.source);
    }
    if (lowered.length > 0) {
      const base = sourceColour && seedColour(token.value, from);
      const baseLowered = sourceColour && base && round(base.c, 4) < round(sourceColour.c, 4);
      const rest = lowered.slice(baseLowered ? 1 : 0);
      const problem = baseLowered
        ? `chroma lowered ${lowered[0]} to fit sRGB: the member is duller than its source${rest.length > 0 ? `; also in ${rest.join(", ")}` : ""}`
        : `chroma lowered to fit sRGB in ${rest.join(", ")}: the member is duller than its source there`;
      context.report({ ...message("value.mapped-srgb", path, problem, "fine if intended; for a member that keeps its chroma, lower the source's chroma or set the member by hand"), sources: [{ path: where }] });
    }
  });
  return made;
}

/** The mapped colour of a cell's operand (the source's mode value the member turns): what the member was asked to hold. */
function sourceOfCell(e: Expr, from: GeneratorSeed, cell: Override["condition"]) {
  return e.kind === "derive" && e.args[0] ? seedColour(e.args[0], from, 0, cell) : undefined;
}
