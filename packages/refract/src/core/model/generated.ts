// The names a generator makes, asked of the grammar (M1.T2.S5): `colors.accent.500` resolves as a reference when `accent` writes a ladder, before
// M1.T3.S7 (scale, ladder), S13 (harmony) and S14 (fluid) expand the generators into tokens. Core names no generator: each generator key's grammar
// node carries `generates` (`schema/builder.ts`: `names(data, token)` and the shortest `hint`), the subsystem (or `grammar/scale.ts`) attaches it,
// and the token slot (`Slot.extras`, `Slot.entryExtras`) says which node a key is.
// TODO(M1.T3.S7): when the generators expand into tokens, `names` is replaced by the expansion; nothing else in the check changes.
import type { Slot } from "../grammar/token.js";
import type { AnyNode, GeneratedNames } from "../schema/builder.js";
import type { GeneratorUse, Token } from "./types.js";

const nodeOf = (p: unknown): AnyNode | undefined => (p && typeof p === "object" && "node" in p ? ((p as { node: AnyNode }).node) : (p as AnyNode | undefined));

/** The node of a generator key in a token slot: the token form's key (`ladder`), else a mode entry's. */
export const generatorNode = (slot: Slot | undefined, key: string): AnyNode | undefined => nodeOf(slot?.extras?.[key]) ?? nodeOf(slot?.entryExtras?.[key]);

/** The paths a generator the token writes makes (`colors.accent.500`); a key whose node makes none (`fluid`) makes none. */
export function generatedNames(token: Pick<Token, "path" | "generators">, use: GeneratorUse, slot: Slot | undefined): GeneratedNames {
  const g = generatorNode(slot, use.key)?.generates;
  return g ? g.names(use.data, { path: token.path, generators: token.generators ?? [] }) : { paths: [] };
}

/** The shortest way to turn on the generator that makes steps in a slot (`ladder: true`, `scale: 1.25`), from its grammar node's own hint. */
export const stepHint = (slot: Slot | undefined): string | undefined =>
  Object.values(slot?.extras ?? {})
    .map((p) => nodeOf(p)?.generates?.hint)
    .find((h) => h !== undefined);
