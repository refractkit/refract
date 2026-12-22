// The manifest's `fonts` (ADR 0005 decision 2; ADR 0002 decision 9 "Font faces", Q482, Q488; plan M1.T6.S21): each face with `preload: true` as `{ href, type, family, crossorigin, brands? }`, for the framework's `<link rel="preload">`.
// `href` is the face's first URL (final, core resolved `fontsBase`); `brands` lists the brands whose `fontFamily` tokens name the family when the base theme does not.
import type { ThemeModel, Token } from "../model/types.js";

/** A stack's families, quotes stripped, lower-cased (a family name holding a comma is not read). */
const familiesOf = (text: string): string[] => text.split(",").map((n) => n.trim().replace(/^(["'])(.*)\1$/, "$2").toLowerCase());
/** The families the `fontFamily` tokens name (literal stacks only): their value and cells without a brand, or only the entries of one brand-mode brand. */
const named = (tokens: readonly Token[], brand?: string): Set<string> =>
  new Set(
    tokens
      .filter((t) => t.kind === "fontFamily")
      .flatMap((t) => [...(brand === undefined ? [t.value] : []), ...t.overrides.filter((o) => o.condition.mode?.["brand"] === brand).map((o) => o.value)])
      .flatMap((e) => {
        const v = e.kind === "literal" ? (e.value as { text?: string; value?: unknown }).text ?? (e.value as { value?: unknown }).value : undefined;
        return typeof v === "string" ? familiesOf(v) : [];
      }),
  );

/** The manifest's `fonts`: one entry per preloaded face (its URLs are final: core resolved `fontsBase`), families and faces in written order; `[]` when none. A family no token names is not listed (it would preload on every page for nothing; `value.face-unnamed` says so). `modeBrands` are the brand-mode brands, `islands` the island brands' models. */
export function fontsOf(model: ThemeModel, modeBrands: readonly string[], islands: readonly { name: string; model: ThemeModel }[]): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const inBase = named(model.tokens);
  for (const fam of model.context.fontFaces) {
    const key = fam.family.toLowerCase();
    const base = inBase.has(key);
    const naming = base ? [] : [...modeBrands.filter((b) => named(model.tokens, b).has(key)), ...islands.filter((i) => named(i.model.tokens).has(key)).map((i) => i.name)];
    if (!base && naming.length === 0) continue;
    for (const face of fam.faces) {
      const p = face.preload;
      if (p === undefined) continue;
      out.push({ href: p.href, ...(p.type !== undefined && { type: p.type }), family: fam.family, crossorigin: p.crossorigin, ...(naming.length > 0 && { brands: naming }) });
    }
  }
  return out;
}
