// What the model does with `typography.fontFaces` (ADR 0002 decision 9; steps 77 and 107): a font stack read as a list of families, the
// fallback face appended to the stacks that name its family (Q675), and the two build reports C55 (a face no `fontFamily` token names) and
// C56 (a weight outside the faces of its family). Printing the faces is M1.T6.S21's.
import { message } from "../../core/messages/make.js";
import type { Message } from "../../core/messages/index.js";
import type { Expr, FontFamilyFaces, Token } from "../../core/model/types.js";
import { formatPath, isPlain } from "../../core/schema/index.js";
import type { CheckSpec, HookContext, Slice } from "../../core/subsystem.js";

// ---- stacks

/** A stack's entries as written (untrimmed), split at the commas outside quotes. */
function stackItems(text: string): string[] {
  const items: string[] = [];
  let cur = "";
  let quote = "";
  for (const c of text) {
    if (quote) {
      if (c === quote) quote = "";
      cur += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      cur += c;
    } else if (c === ",") {
      items.push(cur);
      cur = "";
    } else cur += c;
  }
  items.push(cur);
  return items;
}
/** The family an entry names, quotes stripped (`'JetBrains Mono'` is `JetBrains Mono`). */
const nameOf = (item: string): string => item.trim().replace(/^(["'])(.*)\1$/, "$2");
/** The families of a stack, in order, quotes stripped. A joined stack (`join`, opaque CSS) is one text with whatever it joins: it names no family the build can read, and is read as written. */
export const familiesOf = (text: string): string[] => stackItems(text).map(nameOf);
/** Family names are compared the way CSS does: without regard to case. */
const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** The stack with each family that has a fallback followed by its fallback face (`fallbacks`: lower-cased family to the fallback's name), once however often the family is named; a stack that names the fallback already is left as it is. */
export function withFallbacks(text: string, fallbacks: ReadonlyMap<string, string>): string {
  const items = stackItems(text);
  const names = items.map(nameOf);
  const out: string[] = [];
  const added = new Set<string>();
  items.forEach((item, i) => {
    out.push(item);
    const fb = fallbacks.get(names[i]!.toLowerCase());
    if (fb !== undefined && !added.has(fb) && !names.some((n) => same(n, fb))) {
      added.add(fb);
      out.push(` "${fb}"`);
    }
  });
  return out.join(",");
}

// ---- the tokens hook: the fallback face joins the stacks (Q675)

/** What a literal holds: the value of a typed one, the text of opaque CSS. */
const litValue = (e: Expr): unknown => (e.kind !== "literal" ? undefined : e.value.kind === "css" ? (e.value as { text: string }).text : (e.value as { value: unknown }).value);
const literalText = (e: Expr): string | undefined => {
  if (e.kind !== "literal" || e.value.kind !== "string") return undefined;
  const v = litValue(e);
  return typeof v === "string" ? v : undefined;
};
const mapText = (e: Expr, fn: (text: string) => string): Expr => {
  const text = literalText(e);
  return text === undefined ? e : { kind: "literal", value: { kind: "string", value: fn(text) } };
};

/**
 * The default walk, with every literal stack of a `fontFamily` token (its value and each mode or width cell) that names a family with
 * fallback metrics carrying that family's `"<Family> Fallback"` right after it. A token that reads another (`ref`) takes the stack of the
 * token it reads; a stack that is a `var()`, a join or opaque CSS has no family to read and is left as it is. The token keeps its source.
 */
export function fontFamilyTokens(slice: Slice, context: HookContext): readonly Token[] {
  const walked = context.walk(slice);
  const fallbacks = new Map(context.fontFaces.filter((f) => f.fallback !== undefined).map((f) => [f.family.toLowerCase(), f.fallback!.family] as const));
  if (fallbacks.size === 0) return walked;
  const append = (text: string): string => withFallbacks(text, fallbacks);
  return walked.map((t) => (t.kind !== "fontFamily" ? t : { ...t, value: mapText(t.value, append), overrides: t.overrides.map((o) => ({ ...o, value: mapText(o.value, append) })) }));
}

// ---- C55: a face no fontFamily token names

/** Every stack text a token holds (its value and cells): a literal string, or the text of opaque CSS. */
function stacksOf(t: Token): string[] {
  const text = (e: Expr): string[] => {
    const v = litValue(e);
    return typeof v === "string" ? [v] : [];
  };
  return [...text(t.value), ...t.overrides.flatMap((o) => text(o.value))];
}
const namedBy = (tokens: readonly Token[]): Set<string> => new Set(tokens.filter((t) => t.kind === "fontFamily").flatMap(stacksOf).flatMap(familiesOf).map((n) => n.toLowerCase()));

const faceUnnamed: CheckSpec = {
  sort: "build",
  run: ({ model, brand, brands }) => {
    // a brand's own run says nothing: a family its theme names is the theme's to report, and a brand's token may name any declared face
    if (brand !== undefined) return [];
    const named = namedBy(model.tokens);
    const has = (family: string): boolean => named.has(family.toLowerCase());
    for (const b of brands ?? []) for (const n of namedBy(b.tokens)) named.add(n);
    // (names are compared lower-cased)
    // a stack names the fallback face too (`Inter Fallback`): that is the family's own, not a use
    return model.context.fontFaces
      .filter((f) => !has(f.family))
      .map((f) =>
        message(
          "value.face-unnamed",
          f.source,
          `no fontFamily token names ${JSON.stringify(f.family)}: its faces print but nothing in the theme uses them${f.faces.some((x) => x.preload) ? " (not preloaded)" : ""}`,
          "name it in a fontFamily stack, or remove it (or switch the code off if a literal font-family uses it)",
        ),
      );
  },
};

// ---- C56: a weight outside the faces of its family

const KEYWORD_WEIGHT: Readonly<Record<string, number>> = { normal: 400, bold: 700 };
type Dict = Record<string, unknown>;

/** The face-family a stack is checked against: the first family of the stack that has faces (the one the browser tries first among the hosted). */
const facesOfStack = (text: string, faces: readonly FontFamilyFaces[]): FontFamilyFaces | undefined => {
  for (const name of familiesOf(text)) {
    const hit = faces.find((f) => same(f.family, name));
    if (hit) return hit;
  }
  return undefined;
};
/** A face's weight text as a range: `"400"` is 400 to 400, `"100 900"` the range. */
const rangeOf = (w: string): [number, number] => {
  const [lo, hi] = w.split(" ").map(Number);
  return [lo!, hi ?? lo!];
};

const aliasOf = (v: unknown): string | undefined => (typeof v === "string" ? /^\{([^{}]+)\}$/.exec(v)?.[1] : isPlain(v) && typeof v["ref"] === "string" ? v["ref"] : undefined);

const weightUse: CheckSpec = {
  sort: "build",
  run: ({ model, theme, brand, brands }) => {
    const faces = model.context.fontFaces;
    // a brand's rules are the theme's (it changes token values only), so the theme's run reads them with each brand's tokens: one finding per
    // weight and family, at the theme's path (a brand has no path of its own in the raw theme), naming the brands it also holds in (Q682)
    if (brand !== undefined || faces.length === 0) return [];
    const runs: { name?: string; tokens: readonly Token[] }[] = [{ tokens: model.tokens }, ...(brands ?? [])];
    const byKey = new Map<string, { message: Message; theme: boolean; brands: string[] }>();
    for (const r of runs) {
      for (const f of weightFindings(r.tokens, theme, faces)) {
        const hit = byKey.get(f.key);
        if (hit === undefined) byKey.set(f.key, { message: f.message, theme: r.name === undefined, brands: r.name === undefined ? [] : [r.name] });
        else if (r.name !== undefined) hit.brands.push(r.name);
      }
    }
    return [...byKey.values()].map(({ message: m, theme: inTheme, brands: names }) => {
      if (names.length === 0) return m;
      const list = names.map((n) => JSON.stringify(n)).join(", ");
      return { ...m, problem: `${m.problem}${inTheme ? "; also" : "; only"} in the brand${names.length > 1 ? "s" : ""} ${list}` };
    });
  },
};

/** The C56 findings of one set of tokens (the theme's or a brand's), each with its key (lower-cased family and weight). */
function weightFindings(tokens: readonly Token[], theme: Readonly<Record<string, unknown>>, faces: readonly FontFamilyFaces[]): { key: string; message: Message }[] {
    const found: { key: string; message: Message }[] = [];
    const byPath = new Map(tokens.map((t) => [t.path, t] as const));
    /** What a written value holds as literals, following references through the tokens (their cells too). */
    const literals = (v: unknown, seen: Set<string> = new Set()): unknown[] => {
      const path = aliasOf(v);
      if (path === undefined) return [v];
      const t = byPath.get(path);
      if (t === undefined || seen.has(path)) return [];
      seen.add(path);
      const exprs = [t.value, ...t.overrides.map((o) => o.value)];
      return exprs.flatMap((e) => (e.kind === "literal" ? [litValue(e)] : e.kind === "ref" ? literals({ ref: e.path }, seen) : []));
    };
    const stacks = (v: unknown): string[] => literals(v).filter((x): x is string => typeof x === "string");
    const weights = (v: unknown): number[] =>
      literals(v).flatMap((x) => (typeof x === "number" ? [x] : typeof x === "string" ? (x in KEYWORD_WEIGHT ? [KEYWORD_WEIGHT[x]!] : /^\d+$/.test(x) ? [Number(x)] : []) : []));

    const globals = isPlain(theme["globals"]) && isPlain(theme["globals"]["elements"]) ? theme["globals"]["elements"]["body"] : undefined;
    const bodyFamily = isPlain(globals) && isPlain(globals["css"]) ? globals["css"]["fontFamily"] : undefined;
    const reported = new Set<string>();

    const check = (css: Dict, base: unknown, path: (string | number)[]): void => {
      if (css["fontWeight"] === undefined) return;
      const family = css["fontFamily"] ?? base ?? bodyFamily;
      if (family === undefined) return; // no family known: no check
      const hosted = stacks(family).map((s) => facesOfStack(s, faces)).find((f) => f !== undefined);
      if (hosted === undefined) return; // a family no face is declared for (a system stack, a loader's variable): the build cannot know its weights
      for (const w of weights(css["fontWeight"])) {
        if (hosted.faces.some((f) => { const [lo, hi] = rangeOf(f.weight); return w >= lo && w <= hi; })) continue;
        const key = `${hosted.family.toLowerCase()}|${w}`;
        if (reported.has(key)) continue; // one per weight and family
        reported.add(key);
        const have = [...new Set(hosted.faces.map((f) => f.weight))].join(", ");
        const m = message(
          "value.weight-outside-face",
          formatPath([...path, "fontWeight"]),
          `weight ${w} is outside the faces of ${JSON.stringify(hosted.family)} (${have}): the browser substitutes the nearest weight or synthesises it`,
          `give the face its range (weight: "100 900" for a variable font; a one-line family is weight 400), or add a ${w} face`,
        );
        found.push({ key, message: { ...m, sources: [{ path: hosted.source }] } });
      }
    };

    /** A `css` block is a declaration set; the family a set writes is its own, else the enclosing set's (a part's base for its `when`/`states`/axis entries). A part starts again from the body's. */
    const walk = (node: unknown, path: (string | number)[], base: unknown): void => {
      if (Array.isArray(node)) return node.forEach((x, i) => walk(x, [...path, i], base));
      if (!isPlain(node)) return;
      let here = base;
      if (isPlain(node["css"])) {
        check(node["css"], base, [...path, "css"]);
        here = node["css"]["fontFamily"] ?? base;
      }
      for (const [k, v] of Object.entries(node)) if (k !== "css") walk(v, [...path, k], k === "parts" ? undefined : here);
    };
    for (const root of ["components", "globals"] as const) walk(theme[root], [root], undefined);
    for (const d of ["colors", "typography", "layout", "borders", "effects", "animation"]) {
      const slice = theme[d];
      if (isPlain(slice)) walk(slice["mixins"], [d, "mixins"], undefined);
    }
    return found;
}

export const typographyChecks = { faceUnnamed, weightUse } as const;
