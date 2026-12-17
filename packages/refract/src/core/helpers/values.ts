// Value builders (A0002 decisions 6 and 8): `ref()`, `local()` and the `tokens` tag build plain value objects.
import type { CssJoin } from "../types/raw-theme.generated.js";
import type { TokenPath } from "../types/token-path.js";

/** One part of a join in a declaration (it also takes `local()`). Generated, so a derivation is a type error. */
type CssJoinPart = CssJoin["join"][number];

/** `{ ref }`: a reference to a token. An unknown path is a type error once `<theme>.tokens.d.ts` exists (`strictTokens`). */
export const ref = (path: TokenPath): { ref: TokenPath } => ({ ref: path });

/** `{ local }`: a read of a component variable (component declarations only; the schema says where). */
export const local = (name: string): { local: string } => ({ local: name });

/**
 * `` tokens`calc(-1 * ${ref("borders.width.thin")})` ``: builds a `join`. Adjacent text is concatenated, empty text dropped, a
 * nested join flattened. The result is typed by its parts, so it fits a token value when the parts are references, externals,
 * vars or literals, and a declaration's `css` too; a `local()` part makes it fit `css` only (a token place rejects `local`).
 */
export function tokens<const P extends readonly CssJoinPart[]>(strings: TemplateStringsArray, ...parts: P): { readonly join: readonly (string | P[number])[] } {
  const out: unknown[] = [];
  const push = (x: unknown): void => {
    if (typeof x === "string") {
      if (x === "") return;
      if (typeof out[out.length - 1] === "string") out[out.length - 1] = (out[out.length - 1] as string) + x;
      else out.push(x);
    } else if (x !== null && typeof x === "object" && "join" in x && Array.isArray((x as { join: unknown }).join)) {
      for (const y of (x as { join: unknown[] }).join) push(y);
    } else out.push(x);
  };
  strings.forEach((s, i) => {
    push(s);
    if (i < parts.length) push(parts[i]);
  });
  return { join: out } as never;
}
