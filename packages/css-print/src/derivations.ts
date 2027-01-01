// The derivation data (ADR 0008 decision 6, Q261; `printed-data.ts` has the parts it holds once), written from core's neutral data (`model.derivations`): names through `core.variableName`, printed forms as the sheets print
// them (the declarations `tokenBlock` plans, so the data cannot say what the CSS does not), colours spelled as `oklch()`, layer names as the CSS layers. The golden is
// `packages/theme-fixtures/golden/expected/css-only/derivations.json`.
import type { Core, DerivationResolved, DerivationScale, DerivationSeed, EntryValue, Expr, PrintContext, ThemeModel, ValueEntry } from "@refractkit/core/adapter";
import { layerNames } from "./layers.js";
import { hashOf } from "./printed-hash.js";
import { FLUID_SOURCE } from "./fluid-source.js";
import { PRINTED_MIN } from "./printed-min.js";
import { RETHEME_APPLY_BRANDS_SOURCE, RETHEME_APPLY_SOURCE } from "./retheme-apply-source.js";
import { RETHEME_BRANDS_SOURCE, RETHEME_BRANDS_WIDTHS_SOURCE, RETHEME_SOURCE, RETHEME_WIDTHS_SOURCE } from "./retheme-source.js";
import { isFixed, NAMES_SOURCE, printedData, textOf } from "./printed-data.js";
import type { Decl, Modes, Way } from "./printed-data.js";
import { exprText } from "./expression.js";
import type { Names } from "./expression.js";
import { declarationValue, modeSelector, nameFormOf, seedUnitOf, tokenBlock } from "./tokens.js";
import type { Block, DeclRecord } from "./tokens.js";

type Json = Record<string, unknown>;

/** A step's cells where a scale pins it: each mode entry of the scale (no `v`: the step follows the seed there), then the base's own. */
function pinCells(path: string, scale: string | undefined, scales: Readonly<Record<string, DerivationScale>>, rootSize: number): Json {
  const sc = scale === undefined ? undefined : scales[scale];
  if (sc === undefined) return {};
  const step = path.slice(scale!.length + 1);
  const text = (v: number | string | undefined): Json => (v === undefined ? {} : { v: pinText(v, sc.unit, rootSize) });
  const base = sc.at?.[step];
  // an entry that leaves the step as the base makes it says nothing of it: another mode's may hold there
  const cells = (sc.cells ?? []).filter((c) => c.steps?.[step] !== undefined).map((c) => ({ modes: c.modes, pin: (c.at ?? sc.at)?.[step] }));
  if (base === undefined && cells.every((c) => c.pin === undefined)) return {};
  return { cells: [...(cells.some((c) => c.pin !== base) ? cells.map((c) => ({ modes: c.modes, ...text(c.pin) })) : []), text(base)] };
}
/** A pin as the text the sheet prints for it (a number of px is `20px`, in a rem slot `1.25rem`), so `retheme` writes a pinned step as it is. */
const pinText = (v: number | string, unit: string | null, rootSize: number): string =>
  typeof v === "string" ? v : unit === "rem" ? `${Math.round((v / rootSize) * 1e4) / 1e4 || v / rootSize}rem` : unit === "px" || unit === "ms" ? `${v}${unit}` : String(v);

/**
 * A token that runs between two others (`{ ref, fluid: { value } }`), for `retheme`: its line in each combination of modes that writes another value (no `line`: the text printed there), then the base's: the two ends as the texts they
 * read, the range and what it follows. Nothing for a step of a scale (the scale says it) or for a live one (its text follows by itself).
 */
function linesOf(model: ThemeModel, path: string, t: { readonly scale?: string; readonly form: string }, core: Core, ctx: PrintContext, generated: ReadonlySet<string>): Json {
  const token = model.tokens.find((x) => x.path === path)!;
  const entries: { modes?: Combo; e: Expr }[] = [...token.overrides.filter((o) => o.condition.at === undefined && o.condition.container === undefined).map((o) => ({ modes: o.condition.mode as Combo, e: o.value })).sort((a, b) => Object.keys(b.modes ?? {}).length - Object.keys(a.modes ?? {}).length), { e: token.value }];
  if (t.scale !== undefined || t.form === "expression" || !entries.some((x) => x.e.kind === "fluid")) return {};
  const n: Names = { core, prefix: ctx.prefix, rootSize: ctx.rootSize };
  const cells = atBrandDefault(entries, generated, model);
  return { fluid: cells.map(({ modes, e }) => ({ ...(modes !== undefined && { modes }), ...(e.kind === "fluid" && { line: [exprText(e.small, n), exprText(e.large, n), e.from, e.to, ...(e.follow === undefined ? [] : [e.follow])] }) })) };
}

/** A printed expression at the default brand: a leg run `var(--p-brand-default, X) var(--p-brand-a, Y) …` is X (the other legs are the brands', which `retheme` does not print). `toggles` are the brands' toggle names. */
function atDefaultBrand(text: string, toggles: readonly string[]): string {
  const open = (at: number): { inner: string; end: number } | undefined => {
    const name = toggles.find((n) => text.startsWith(`var(${n}, `, at));
    if (name === undefined) return undefined;
    const from = at + name.length + 6;
    let depth = 1, i = from;
    for (; i < text.length && depth > 0; i++) depth += text[i] === "(" ? 1 : text[i] === ")" ? -1 : 0;
    return { inner: text.slice(from, i - 1), end: i };
  };
  let out = "";
  for (let i = 0; i < text.length; ) {
    const first = open(i);
    if (first === undefined) {
      out += text[i++];
      continue;
    }
    // the whole run of legs: the first is the default brand's (the registry puts the default first)
    out += atDefaultBrand(first.inner, toggles);
    i = first.end;
    for (let next = text[i] === " " ? open(i + 1) : undefined; next !== undefined; next = text[i] === " " ? open(i + 1) : undefined) i = next.end;
  }
  return out;
}
const brandToggles = (model: ThemeModel, core: Core, prefix: string, generated: ReadonlySet<string>): string[] => [...generated].flatMap((m) => ((model.context.modes[m] as { values?: readonly string[] }).values ?? []).map((v) => core.toggleName(m, v, { prefix })));

type Combo = Readonly<Record<string, string | boolean>>;
const namesOf = (model: ThemeModel, core: Core, ctx: PrintContext): Names => ({ core, prefix: ctx.prefix, rootSize: ctx.rootSize, seedUnit: (path) => seedUnitOf(model, core, path), nameForm: nameFormOf(core.values(model)), ...(model.context.external !== undefined && { externalPrefix: model.context.external.prefix }) });
/**
 * What a ladder over another colour reads at its base, by path: the text of a token that also writes a value for a mode's default, which no declaration shows. `retheme` picks the ladder's anchor and row there, as the build does.
 * The data says it as a declaration for a mode value no mode has (`""`), as the token's `resolved` entry does.
 */
function baseTexts(model: ThemeModel, core: Core, ctx: PrintContext, root?: ThemeModel["derivations"]): ReadonlyMap<string, { mode: string; text: string }> {
  const d = model.derivations!;
  const tokenOf = new Map(model.tokens.map((t) => [t.path, t] as const));
  const modes = Object.entries(model.context.modes).filter(([, info]) => info.generated !== true);
  const unset: Combo = Object.fromEntries(modes.map(([m]) => [m, ""]));
  const out = new Map<string, { mode: string; text: string }>();
  const seen = new Set<string>();
  let n: Names | undefined;
  const go = (e: Expr): void => {
    if (e.kind === "derive") e.args.forEach(go);
    else if (e.kind === "fluid") [e.small, e.large].forEach(go);
    const t = e.kind === "ref" && !seen.has(e.path) ? tokenOf.get(e.path) : undefined;
    if (t === undefined) return;
    seen.add(t.path);
    const mode = modes.find(([m, info]) => d.tokens[t.path]?.dep.includes(m) && t.overrides.some((o) => o.condition.mode?.[m] === ((info as { default?: string }).default ?? false)))?.[0];
    if (mode !== undefined) out.set(t.path, { mode, text: declarationValue(core.entryAt(model, t.path, unset)!, (n ??= namesOf(model, core, ctx))) });
    go(t.value);
  };
  for (const path of Object.keys(d.ladders)) if (freeLabels(model, path, d.ladders[path]!, root) !== undefined) go({ kind: "ref", path });
  return out;
}
/**
 * The cells of a structured value that holds worked-out colours (a shadow's `alpha(…)`), by path: the text in each combination of its modes, cut where a colour stands, `[text, entry, text, …]` with the entry's key in `resolved`
 * (`effects.shadow.md#0`). The text is the printer's own: each such colour is printed as a variable that marks its place.
 */
function foldCells(model: ThemeModel, core: Core, ctx: PrintContext, resolved: Readonly<Record<string, DerivationResolved>>, generated: ReadonlySet<string>, root: ThemeModel = model): ReadonlyMap<string, readonly { modes?: Combo; v: string[] }[]> {
  const out = new Map<string, { modes?: Combo; v: string[] }[]>();
  let n: Names | undefined;
  for (const t of model.tokens) {
    if (resolved[`${t.path}#0`] === undefined) continue;
    n ??= namesOf(model, core, ctx);
    const combos: (Combo | undefined)[] = (t.vary ?? []).length > 0 && t.cells !== undefined ? t.cells.map((c) => c.modes) : [undefined];
    const cells = combos.map((modes) => ({ ...(modes !== undefined && { modes }), v: declarationValue(marked(core.entryAt(model, t.path, modes ?? {})!), n!).split(/var\(--#(\d+)\)/).map((x, i) => (i % 2 === 1 ? `${t.path}#${x}` : x)) }));
    const own = atBrandDefault(cells, generated, root);
    out.set(t.path, own.every((c) => c.v.join("\0") === own[0]!.v.join("\0")) ? [{ v: own[0]!.v }] : own);
  }
  return out;
}
/** The entry with each worked-out colour as `var(--#<n>)`, counted as core counts them. */
function marked(e: ValueEntry): ValueEntry {
  let count = 0;
  const fields: Record<string, "resolved" | "expression"> = { ...e.fields };
  const go = (x: Expr, value: unknown, top: boolean): Expr => {
    if (x.kind === "derive" && x.fn !== "join" && (value as { kind?: string } | undefined)?.kind === "color") return { kind: "var", name: `--#${count++}` };
    if (x.kind !== "struct") return top || value === undefined || x.kind !== "literal" ? x : { kind: "literal", value: value as EntryValue as never };
    return {
      ...x,
      layers: x.layers.map((l, i) =>
        Object.fromEntries(
          Object.entries(l).map(([k, f]) => {
            if (top && e.fields?.[k] !== "resolved") return [k, f];
            const before = count;
            const made = go(f, (value as { value?: Record<string, unknown>[] } | undefined)?.value?.[i]?.[k], false);
            if (top && count > before) fields[k] = "expression";
            return [k, made];
          }),
        ),
      ),
    };
  };
  return e.derivation === undefined ? e : { ...e, derivation: go(e.derivation, e.value, true), fields };
}
/** The modes a token's declarations depend on, in the order of the data's `modes`, without the brand's. */
const depOf = (t: { dep: readonly string[] }, model: ThemeModel): string[] =>
  Object.entries(model.context.modes).filter(([m, info]) => info.generated !== true && t.dep.includes(m)).sort((a, b) => a[1].order - b[1].order).map(([m]) => m);

/** The combinations of modes in which a token's `at` value is the one that holds, at a width. */
const keptOf = (kept: readonly Combo[] | undefined, generated: ReadonlySet<string>, model: ThemeModel): Json => {
  const cells = atBrandDefault((kept ?? []).map((modes) => ({ modes })), generated, model);
  return cells.length > 0 ? { kept: cells } : {};
};
/** The scales as the data holds them: a cell of the generated brand mode is the brand's, the default brand's is the theme's. */
const scalesOf = (scales: Readonly<Record<string, DerivationScale>>, generated: ReadonlySet<string>, model: ThemeModel): Record<string, DerivationScale> =>
  Object.fromEntries(
    Object.entries(scales).map(([p, { cells, ...x }]) => {
      const own = atBrandDefault(cells ?? [], generated, model);
      return [p, { ...x, ...(own.length > 0 && { cells: own }) }];
    }),
  );
/** A scale without the pins of its cells that are the base's. */
const withoutSamePins = ({ cells, ...x }: DerivationScale): Json => ({ ...x, ...(cells !== undefined && { cells: cells.map(({ at, ...c }) => ({ ...c, ...(JSON.stringify(at) !== JSON.stringify(x.at ?? {}) && { at }) })) }) });
/** The cells that hold at the default brand, without the brand in their modes. */
function atBrandDefault<C extends { modes?: Combo }>(cells: readonly C[], generated: ReadonlySet<string>, model: ThemeModel): C[] {
  return cells.flatMap((c) => {
    const brandIn = Object.keys(c.modes ?? {}).find((m) => generated.has(m));
    if (brandIn === undefined) return [c];
    if (c.modes![brandIn] !== (model.context.modes[brandIn] as { default?: string }).default) return [];
    const { modes, ...rest } = c;
    const left = Object.entries(modes!).filter(([m]) => m !== brandIn);
    return [{ ...rest, ...(left.length > 0 && { modes: Object.fromEntries(left) }) } as C];
  });
}
/** A printed text that holds a colour worked out from another (a number, or a live step's own lightness): a mode's block that repeats it is stale once the seed moves. */
const WORKED_OUT = /oklch\((?:[\d.]|from \S+ [\d.]+%)/;

/**
 * The labels a table ladder's anchor is picked from each time its source changes: a ladder over a reference or a derived colour is defined where the source is, so a child theme that changes the source picks the step nearest the new lightness (and the row of the
 * table by the new chroma). So is one a brand gives a value where the theme (`root`) has a reference. A ladder with a seed of its own keeps the anchor and the row a child names (`anchorFrom`); where the theme writes the anchor, it is the only choice and the row follows the new seed.
 */
function freeLabels(model: ThemeModel, path: string, ladder: { curve: string; labels: readonly number[]; at: Readonly<Record<string, unknown>>; anchor?: number }, root?: NonNullable<ThemeModel["derivations"]>): readonly number[] | undefined {
  const t = model.tokens.find((x) => x.path === path);
  if (ladder.curve !== "table" || ladder.anchor === undefined || t === undefined) return undefined;
  const data = t.generators?.find((g) => g.key === "ladder")?.data as { anchor?: unknown; anchorFrom?: unknown } | undefined;
  if (data?.anchorFrom !== undefined) return undefined;
  // a harmony's member takes its source's, the row of the table too
  const parent = model.tokens.find((x) => x.generators?.some((g) => g.key === "harmony" && g.source === t.source));
  if (parent !== undefined) return parent.path in model.derivations!.ladders ? freeLabels(model, parent.path, model.derivations!.ladders[parent.path]!, root) : [ladder.anchor];
  // an anchor written in the theme stays, and nothing keeps the old seed: the row is the new colour's
  if (typeof data?.anchor === "number") return [ladder.anchor];
  if (model.derivations!.tokens[path]?.seed !== undefined && !(root !== undefined && root.tokens[path]?.seed === undefined)) return undefined;
  const open = ladder.labels.filter((l) => !(String(l) in ladder.at));
  return open.length > 0 ? open : ladder.labels;
}
/** The ladders as the data holds them. */
const laddersOf = (model: ThemeModel, ladders: NonNullable<ThemeModel["derivations"]>["ladders"], root?: ThemeModel["derivations"]): Record<string, Json> =>
  Object.fromEntries(
    Object.entries(ladders).map(([p, l]) => {
      const free = freeLabels(model, p, l, root);
      // (each step's entry in `resolved` has its label and what it is pinned to)
      const { labels: _labels, at: _at, ...own } = l;
      return [p, { ...own, ...(free !== undefined && { free }), ...(free !== undefined && model.tokens.some((t) => t.path.startsWith(`${p}.`) && t.value.kind === "derive" && t.form?.css === "expression") && { live: true }) }];
    }),
  );

/** Whether an entry's colour is computed again in a mode's block (`["theme","dark"]`; the root's: ""): it reads a source there. */
function madeIn(r: DerivationResolved | undefined, k: string, model: ThemeModel): boolean {
  const [mode, value] = k === "" ? [] : (JSON.parse(k) as [string, string | boolean]);
  const cells = (r?.cells ?? []).filter((c) => c.scope === undefined && (mode !== undefined ? c.modes?.[mode] === value : Object.entries(c.modes ?? {}).every(([m, v]) => v === ((model.context.modes[m] as { default?: string | boolean } | undefined)?.default ?? false))));
  return cells.length > 0 && cells.every((c) => !isFixed(c.own ?? r!));
}

/** The legs of a toggle expression, `var(--p-m-a, X) var(--p-m-b, Y)`; undefined for any other text. */
function legsOf(text: string, names: readonly { m: string; v: string | boolean; open: string }[]): { m: string; v: string | boolean; open: string; text: string }[] | undefined {
  const out: { m: string; v: string | boolean; open: string; text: string }[] = [];
  for (let i = 0; i < text.length; i++) {
    const name = names.find((x) => text.startsWith(x.open, i));
    if (name === undefined) return undefined;
    const from = i + name.open.length;
    let depth = 1;
    for (i = from; i < text.length && depth > 0; i++) depth += text[i] === "(" ? 1 : text[i] === ")" ? -1 : 0;
    out.push({ ...name, text: text.slice(from, i - 1) });
  }
  return out;
}
/** How a colour is made in the cells of a combination of modes, where every one is worked out from another colour. */
function waysAt(r: DerivationResolved | undefined, combo: Combo, generated: ReadonlySet<string>, model: ThemeModel): Json[] {
  if (r === undefined) return [];
  const { cells, ...way } = r;
  const all = atBrandDefault(cells.filter((c) => c.scope === undefined), generated, model).filter((c) => Object.entries(combo).every(([m, v]) => (c.modes?.[m] ?? v) === v)).map((c) => c.own ?? way);
  return all.some((w) => isFixed(w as Way)) ? [] : all;
}

/** A live colour's printed text: an expression the browser computes. */
const LIVE = /^(?:oklch\(from |var\()/;

/**
 * What each brand-mode brand changes in the data, so `retheme` can work inside it: an entry replaces the theme's entry of the same key, and only what differs is held. A brand's seeds and what its tokens point at are data; a colour or a step that
 * follows from them is not (`retheme` computes it), so a brand that only moves a seed costs that seed. Read off the brand's own model (`Derivations.brands`), printed as a theme of its own.
 */
function brandsData(model: ThemeModel, core: Core, ctx: PrintContext, full: Block, modes: Modes, generated: ReadonlySet<string>, wide: ReadonlySet<string>, seedTokens: ReadonlySet<string>, rootTokens: Json): Json {
  const d = model.derivations!;
  const out: Json = {};
  const rootFolds = foldCells(model, core, ctx, d.resolved, generated);
  const rootLadders = laddersOf(model, d.ladders);
  const rootScales = scalesOf(d.scales, generated, model);
  const info = [...generated].map((m) => model.context.modes[m]!)[0];
  const toggles = brandToggles(model, core, ctx.prefix, generated);
  const selectors = info?.kind === "values" ? info.selectors : undefined;
  const rootBases = baseTexts(model, core, ctx);
  const names = Object.keys(model.context.modes).filter((m) => !generated.has(m)).flatMap((m) => {
    const x = model.context.modes[m]!;
    return (x.kind === "values" ? x.values : [true, false]).map((v) => ({ m, v, open: `var(${core.toggleName(m, v === true ? "on" : v === false ? "off" : v, { prefix: ctx.prefix })}, ` }));
  });
  const defaults: Combo = Object.fromEntries(Object.entries(model.context.modes).map(([m, x]) => [m, x.kind === "values" ? x.default : false]));
  const seedKeyOf = new Map(Object.entries(d.seeds).flatMap(([k, s]) => (s.token === null ? [] : [[s.token, k] as const])));
  for (const [name, own] of Object.entries(d.brands ?? {})) {
    const b = own.derivations!;
    const block = tokenBlock(own, core, ctx.prefix, ctx.rootSize, { untrimmed: true });
    const tokenOf = new Map(own.tokens.map((t) => [t.path, t] as const));
    // a seed keeps the key the theme gives it, whichever form the brand writes it in
    const keyOf = new Map(Object.entries(b.seeds).map(([k, s]) => [k, (s.token !== null && seedKeyOf.get(s.token)) || k] as const));
    const seeds: Json = {};
    const tokens: Json = {};
    const resolved: Json = {};
    const folds = foldCells(own, core, ctx, b.resolved, generated, model);
    const ownScales = scalesOf(b.scales, generated, model);
    const bases = baseTexts(own, core, ctx, d);
    /** A brand's text of a seed, with the theme's where the colour is made the same way in both: such a colour follows, it is no value the brand writes (a call for the page tells one by its text). */
    const written = (path: string, now: string, was: string, combo: Combo): string => {
      if (now === was) return now;
      const [x, y] = [legsOf(now, names), legsOf(was, names)];
      if (x !== undefined || y !== undefined) return (x ?? y!).map((l) => `${l.open}${written(path, x === undefined ? now : l.text, y?.find((o) => o.open === l.open)?.text ?? was, { ...combo, [l.m]: l.v })})`).join(" ");
      const [p, q] = [b.resolved[path], d.resolved[path]].map((r) => JSON.stringify(waysAt(r, combo, generated, model)));
      return p !== undefined && p !== "[]" && p === q ? was : now;
    };
    for (const [path, t] of Object.entries(b.tokens)) {
      const root = d.tokens[path];
      const was = full.decls.get(path)?.filter((x) => x.mode === undefined || !generated.has(x.mode));
      const now = block.decls.get(path);
      if (root === undefined || was === undefined || now === undefined) continue;
      const rootText = brandText(was, (text) => atDefaultBrand(text, toggles));
      const text = brandText(now, (x) => x);
      for (const [m, base] of [[rootText, rootBases.get(path)], [text, bases.get(path)]] as const) if (base !== undefined && base.text !== m.get("")) m.set(JSON.stringify([base.mode, ""]), base.text);
      // each mode value either side prints a declaration for; a missing one is the base's text (the sheet leaves a block's declaration out where no value of the mode changes it)
      const cells = [...new Set([...rootText.keys(), ...text.keys()])];
      const at = (m: Map<string, string>, k: string): string => m.get(k) ?? m.get("")!;
      const r = b.resolved[path];
      const seed = t.seed === undefined ? undefined : keyOf.get(t.seed)!;
      const colour = tokenOf.get(path)!.kind === "color";
      // (a value that is a seed in the brand only, at one width, is no seed of the data: its text says it)
      const follows = folds.has(path) && rootFolds.has(path) ? true : seed !== undefined && !seedTokens.has(path) ? false : r !== undefined ? !isFixed(r) && !(seedTokens.has(path) && r.cells.some((c) => isFixed(c.own ?? r))) && ![...text.values(), ...rootText.values()].some((x) => LIVE.test(x)) : t.scale !== undefined && t.form !== "expression" ? true : seed !== undefined && !colour && cells.length === 1;
      // a colour made by functions in one mode only follows there
      const derivedAt = (k: string): boolean => [r, d.resolved[path]].every((x) => madeIn(x, k, model)) && [text, rootText].every((m) => /^oklch\([\d.]/.test(at(m, k)));
      const own = new Map(cells.map((k) => [k, !seedTokens.has(path) || (k !== "" && !text.has(k)) ? at(text, k) : written(path, at(text, k), at(rootText, k), k === "" ? defaults : Object.fromEntries([JSON.parse(k) as [string, string | boolean]]))] as const));
      const sameText = follows ? true : cells.every((k) => own.get(k) === at(rootText, k) || (!seedTokens.has(path) && derivedAt(k)));
      const [dep, rootDep] = [t, root].map((x) => depOf(x, model)) as [string[], string[]];
      // the modes whose blocks must hold the token when a seed moves: the ones it varies by with no declaration in the sheet, and, for a value (an expression's text stays), the ones the sheet declares it for
      const printed = new Set(was.flatMap((x) => (x.mode === undefined || x.bind === true ? [] : [x.mode])));
      const vary = Object.keys(model.context.modes).filter((m) => !generated.has(m) && !dep.includes(m) && (printed.has(m) ? wide.has(path) || seedTokens.has(path) || t.form !== "expression" || r !== undefined || folds.has(path) : (tokenOf.get(path)!.vary ?? []).includes(m)));
      const rootVary = (rootTokens[path] as Json)["vary"] ?? [];
      const pins = folds.has(path) ? { cells: folds.get(path)! } : pinCells(path, t.scale, ownScales, ctx.rootSize);
      const kept = keptOf(t.kept, generated, model);
      const lines = linesOf(model, path, t, core, ctx, generated);
      const same = JSON.stringify([lines["fluid"], t.form, seed, dep, vary, t.scale, kept, pins]) === JSON.stringify([(rootTokens[path] as Json)["fluid"], root.form, root.seed, rootDep, rootVary, root.scale, keptOf(root.kept, generated, model), rootFolds.has(path) ? { cells: rootFolds.get(path)! } : pinCells(path, root.scale, rootScales, ctx.rootSize)]);
      if (!same || !sameText)
        tokens[path] = {
          form: t.form,
          ...(dep.join() !== rootDep.join() && { dep }),
          ...(vary.length > 0 && { vary }),
          ...(t.scale !== undefined && { scale: t.scale }),
          ...kept,
          ...pins,
          ...lines,
          ...(seed !== undefined && { seed: true }),
          text: textOf(dep, cells.filter((k) => k === "" || (text.has(k) && own.get(k) !== own.get(""))).map((k): Decl => {
            const [mode, modeValue] = k === "" ? [] : (JSON.parse(k) as [string, string | boolean]);
            return { value: own.get(k)!, ...(mode !== undefined && { mode, modeValue: modeValue! }) };
          }), modes),
        };
    }
    const strip = (x: DerivationResolved | undefined): Json | undefined => {
      if (x === undefined) return undefined;
      const { cells, ...rest } = x;
      return { ...rest, cells: atBrandDefault(cells, generated, model).flatMap(({ scope, modes: at, colour, own: way }) => (scope !== undefined ? [] : [{ ...(at !== undefined && { modes: at }), ...(isFixed(way ?? x) && { value: core.spell(colour, "oklch") }), ...(way !== undefined && { own: way }) }])) };
    };
    for (const path of new Set([...Object.keys(b.resolved), ...Object.keys(d.resolved)])) {
      if (d.tokens[path.split("#")[0]!] === undefined) continue;
      const [nowR, wasR] = [strip(b.resolved[path]), strip(d.resolved[path])];
      if (JSON.stringify(nowR) !== JSON.stringify(wasR)) resolved[path] = nowR ?? null;
    }
    for (const [k, s] of Object.entries(b.seeds)) {
      const key = keyOf.get(k)!;
      const was = d.seeds[key];
      if (s.token !== null && d.tokens[s.token] === undefined) continue;
      const isColour = s.unit === undefined;
      if (was === undefined || (isColour ? was.unit !== undefined : JSON.stringify(s) !== JSON.stringify(was))) seeds[key] = s;
    }
    const laddered = ({ anchor, row, free, live }: Json): Json => Object.fromEntries(Object.entries({ anchor, row, free, live }).filter(([, v]) => v !== undefined));
    const ladders = Object.fromEntries(
      Object.entries(laddersOf(own, b.ladders, d)).flatMap(([p, l]) => {
        const now = laddered(l);
        return rootLadders[p] !== undefined && JSON.stringify(now) === JSON.stringify(laddered(rootLadders[p])) ? [] : [[p, now]];
      }),
    );
    // the pins are in the steps' own cells
    const scaleOf = ({ at: _at, cells, ...x }: DerivationScale): Json => {
      const left = (cells ?? []).map(({ at: _pins, ...c }) => c);
      return { ...x, base: keyOf.get(x.base) ?? x.base, ...(left.some((c) => Object.keys(c).length > 1) && { cells: left }) };
    };
    const scales = Object.fromEntries(Object.entries(ownScales).flatMap(([p, x]) => (rootScales[p] !== undefined && JSON.stringify(scaleOf(x)) === JSON.stringify(scaleOf(rootScales[p]!)) ? [] : [[p, scaleOf(x)]])));
    const selector = selectors?.[name];
    out[name] = Object.fromEntries(Object.entries({ selector, seeds, tokens, resolved, ladders, scales }).filter(([, v]) => v !== undefined && (typeof v === "string" || Object.keys(v).length > 0)));
  }
  return out;
}
/** A token's declarations by mode value (`""` the root's): the media-bound ones repeat a value's own. */
const brandText = (decls: readonly DeclRecord[], read: (text: string) => string): Map<string, string> =>
  new Map(decls.filter((x) => x.bind !== true && x.scope === undefined).map((x) => [x.mode === undefined ? "" : JSON.stringify([x.mode, x.modeValue]), read(x.value)] as const));

/** The data as `derivations.js` prints it (`{ prefix, layer, rootSize, modes, scopes, seeds, names, tokens, resolved, ladders, scales }`, with `brand` and `brands`, and `widths`; the golden's `data`), and the names of the functions it uses. An entry of `tokens` has no `variable`: the module fills it in from `names`. */
export function derivationData(model: ThemeModel, core: Core, ctx: PrintContext, block: Block, full: Block = block): { data: Json; functions: string[] } | undefined {
  const d = model.derivations;
  if (d === undefined) return undefined;
  // the unit a scale's steps round in is its base's, read with no modes and no width: the theme's own at every width, as in the sheet (a text such as `1.25em` at a width does not change it)
  const inTheme: Core = { ...core, valueAt: (m, path, ...where) => (where.length === 0 ? core.valueAt(model, path) : core.valueAt(m, path, ...where)) };
  const at = (d.widths ?? []).map(({ px, model: m }) => ({ px, m, block: tokenBlock(m, inTheme, ctx.prefix, ctx.rootSize), full: tokenBlock(m, inTheme, ctx.prefix, ctx.rootSize, { untrimmed: true }) }));
  // the tokens whose text a width changes: a mode's block says their value again at every width
  const texts = (b: Block, p: string): string => JSON.stringify(b.decls.get(p)?.map((x) => x.value));
  const wide = new Set(Object.keys(d.tokens).filter((p) => at.some((w) => texts(w.full, p) !== texts(full, p))));
  // a seed is one at every width, also where its base refers to another token there
  const seedTokens = new Set(Object.values(d.seeds).flatMap((s) => s.token ?? []));
  const made = dataOf(model, core, ctx, block, full, wide, seedTokens);
  if (at.length > 0) {
    const { queryUnit } = model.context;
    made.data["widths"] = at.map(({ px, m, ...w }) => [`(width >= ${queryUnit === "px" ? `${px}px` : `${px / 16}${queryUnit}`})`, changes(made.data, dataOf(m, inTheme, ctx, w.block, w.full, wide, seedTokens).data)]);
  }
  // a scale over a text in a mode (1.25em), or over a reference in a theme with a product or a sum: the form for widths is the one that leaves such a step to the browser, and that works out `calc()`
  else {
    const all = [made.data, ...Object.values((made.data["brands"] ?? {}) as Entries)];
    const holds = (part: string, paths?: readonly string[]): boolean => all.some((x) => Object.entries((x["tokens"] ?? {}) as Entries).some(([p, t]) => (paths?.includes(p) ?? true) && JSON.stringify(t["text"]).includes(part)));
    if (all.some((x) => Object.values((x["scales"] ?? {}) as Record<string, DerivationScale>).some((sc) => sc.cells?.some((c) => typeof c.value === "string"))) || (holds("calc(") && holds("var(", Object.keys(d.scales)))) made.data["widths"] = [];
  }
  return { data: printedData(made.data), functions: made.functions };
}
type Entries = Record<string, Json>;
/**
 * What the data at one width changes: the entries that are another there, whole. The theme's seeds stay the seeds (a literal a width gives a derived token is no seed, a seed that is a reference there still is one), and a token is written again in the
 * same modes at every width. A ladder's anchor and row are picked once, from the base. A scale's step, which `retheme` works out again, is told only for its settings (a theme with brands reads its text too).
 */
function changes(base: Json, now: Json): Json {
  const out: Json = {};
  const seeds = base["seeds"] as Entries;
  const tokensOf = (list: Entries): Set<unknown> => new Set(Object.values(list).map((s) => s["token"]));
  const seedTokens = tokensOf(seeds);
  for (const key of ["seeds", "tokens", "resolved", "scales", "brands"]) {
    const [was, is] = [base[key], now[key]] as [Entries | undefined, Entries | undefined];
    const found: Json = {};
    // a colour made from another one at a width only has no entry at the base
    for (const p of Object.keys(key === "resolved" ? { ...was, ...is } : (was ?? {}))) {
      const x = was?.[p] ?? {};
      let y = is?.[p] ?? (key === "resolved" ? { ...x, cells: [] } : x);
      if (key === "tokens") y = { ...seeded(p, y, seedTokens), ...(x["vary"] !== undefined && { vary: x["vary"] }) };
      if (key === "brands") {
        const own = (x["seeds"] ?? {}) as Entries;
        const known = { ...seeds, ...own }, knownTokens = tokensOf(known);
        // a ladder's anchor and row are the base's at every width, so one that only a width changes is none
        const { ladders: _ladders, ...rest } = y;
        y = {
          ...rest,
          ...(x["ladders"] !== undefined && { ladders: x["ladders"] }),
          seeds: { ...Object.fromEntries(Object.entries(own).map(([k, v]) => [k, (now["seeds"] as Entries)[k] ?? v])), ...Object.fromEntries(Object.entries((y["seeds"] ?? {}) as Entries).filter(([k]) => k in known)) },
          tokens: Object.fromEntries(Object.entries((y["tokens"] ?? {}) as Entries).map(([k, t]) => [k, { ...seeded(k, t, knownTokens), ...(t["vary"] !== undefined && { vary: t["vary"] }) }])),
        };
      }
      // a step left to the browser is written from its text
      const told = (t: Json): string => JSON.stringify(Object.entries(t).filter(([k, v]) => k !== "text" || base["brands"] !== undefined || JSON.stringify(v).includes("calc(") || !(key === "tokens" && t["scale"] !== undefined && t["form"] !== "expression")).sort());
      if (told(x) !== told(y)) found[p] = y;
    }
    if (Object.keys(found).length > 0) out[key] = found;
  }
  return out;
}
/** A token's entry without its `vary`, and without a seed the theme does not have. */
const seeded = (path: string, { vary: _vary, seed, ...t }: Json, seedTokens: ReadonlySet<unknown>): Json => ({ ...t, ...(seed !== undefined && seedTokens.has(path) && { seed }) });
/** The data of a model at one width (its base). `wide`: the tokens whose text another width changes. `seedTokens`: the theme's seeds. */
function dataOf(model: ThemeModel, core: Core, ctx: PrintContext, block: Block, full: Block, wide: ReadonlySet<string>, seedTokens: ReadonlySet<string>): { data: Json; functions: string[] } {
  const d = model.derivations!;
  const prefix = ctx.prefix;
  const name = (path: string): string => core.variableName(path, { prefix });
  const modes: Record<string, Modes[string] & Json> = {};
  // The generated `brand` mode is not in the data and is named nowhere in it (Q857, ADR 0003 decision 9: `retheme`'s base is always the root theme, at the default brand): its declarations other than the root's are dropped, `dep` lists no
  // brand, and a cell read at a brand value is dropped, the default brand's cell keeping its other modes. So every mode the data names is in `modes`.
  const generated = new Set(Object.entries(model.context.modes).filter(([, info]) => info.generated === true).map(([m]) => m));
  const toggles = brandToggles(model, core, prefix, generated);
  const printed = (text: string): string => atDefaultBrand(text, toggles);
  for (const [m, info] of Object.entries(model.context.modes).sort((a, b) => a[1].order - b[1].order)) {
    if (info.generated === true) continue;
    modes[m] = {
      attribute: core.modeAttributeName(m, { prefix }),
      values: info.kind === "values" ? [...info.values] : [false, true],
      default: info.kind === "values" ? info.default : false,
      // the toggle variables of the mode's values, in the order a toggle expression lists them (a boolean mode: on, off)
      toggles: (info.kind === "values" ? [...info.values] : [true, false]).map((w) => [w, core.toggleName(m, w === true ? "on" : w === false ? "off" : w, { prefix })]),
      // the selector of each value's block, as the sheet writes it (a copy of a mode block under a selector is this one under it)
      selectors: (info.kind === "values" ? [...info.values] : [false, true]).map((w) => [w, modeSelector(core, prefix, m, w)]),
      // the selectors of the parts that fix a value (`sets`, ADR 0003 decision 6), the rule's list: a copy of the rule under another selector is this one under it;
      // with brands not on an element with the mode's attribute, which wins there: a brand's call leaves out a block that is the page's own, so its copy of the part's rule would beat the page's block for the attribute
      ...(block.sets.some((x) => x.mode === m) && { sets: block.sets.filter((x) => x.mode === m).map((x) => [x.value, generated.size > 0 ? x.selectors.map((one) => `${one}:not([${core.modeAttributeName(m, { prefix })}])`) : x.selectors]) }),
      ...(info.kind === "values" && info.bind !== undefined && { bind: Object.fromEntries(Object.entries(info.bind).map(([v, b]) => [v, `(${b.feature}: ${b.value})`])) }),
    };
  }
  // the default brand's block and the toggle names of the brands: the root's values are at the default brand, so `retheme` reads a toggle run as its default leg and writes that block again
  const brandMode = [...generated][0];
  const brand = brandMode === undefined ? undefined : ` :where(${modeSelector(core, prefix, brandMode, (model.context.modes[brandMode] as { default: string }).default)})`;
  const scopes: Json = {};
  for (const s of model.scopes ?? []) {
    if (s.model === undefined || s.changed.length === 0) continue;
    scopes[s.name] = { attribute: core.modeAttributeName("brand", { prefix }), value: core.kebab(s.name), depth: s.depth };
  }
  const folds = foldCells(model, core, ctx, d.resolved, generated);
  const bases = baseTexts(model, core, ctx);
  const scales = scalesOf(d.scales, generated, model);
  const tokenModes = new Map(model.tokens.map((t) => [t.path, t.vary ?? []] as const));
  // the modes a token varies by, in the model, that its printed declaration does not depend on (an alias of a moded token) and that no printed declaration of it is for: the sheet leaves it out of that mode's blocks (Q1376), so `retheme` writes it there;
  // and the modes whose blocks repeat a seed's own value, or a colour worked out from one, which would keep the old one
  const stale = (path: string, decls: readonly DeclRecord[]): boolean => wide.has(path) || d.tokens[path]!.seed !== undefined || (d.resolved[path] !== undefined || folds.has(path)) && decls.some((r) => WORKED_OUT.test(r.value));
  const extra = (path: string, decls: readonly DeclRecord[]): string[] => (tokenModes.get(path) ?? []).filter((m) => !generated.has(m) && !d.tokens[path]!.dep.includes(m) && (stale(path, decls) || !decls.some((r) => r.mode === m && r.scope === undefined && r.bind !== true)));
  const tokens: Json = {};
  for (const [path, t] of Object.entries(d.tokens)) {
    // `full` plans every token, `block` the printed ones (`tokens: used` trims the sheet, not the data: `retheme` works out a token the sheet leaves out and writes only the printed ones, Q1034)
    const own = full.decls.get(path);
    if (own === undefined) continue; // a token the sheet leaves out (reported by the css adapter)
    const records = own.filter((r) => r.scope === undefined && r.bind !== true && (r.mode === undefined || !generated.has(r.mode)));
    const dep = depOf(t, model);
    // the token has a declaration in the default brand's block (`[data-df-brand="default"]`): `retheme` writes that block again, over the modes the token depends on
    const atBrand = own.some((r) => r.scope === undefined && r.bind !== true && r.mode !== undefined && generated.has(r.mode) && r.modeValue === (model.context.modes[r.mode] as { default?: string }).default);
    tokens[path] = {
      variable: name(path),
      ...(!block.decls.has(path) && { off: true }),
      ...(atBrand && { brand: true }),
      form: t.form,
      // in the order of `modes`, which a toggle expression follows
      dep,
      ...(extra(path, own).length > 0 && { vary: extra(path, own) }),
      ...(t.scale !== undefined && { scale: t.scale }),
      ...keptOf(t.kept, generated, model),
      ...(folds.has(path) ? { cells: folds.get(path)! } : pinCells(path, t.scale, scales, ctx.rootSize)),
      ...linesOf(model, path, t, core, ctx, generated),
      ...(t.seed !== undefined && { seed: true }),
      text: textOf(dep, [...records, ...baseRecord(bases.get(path), records)].map((r: Decl): Decl => ({ value: printed(r.value), ...(r.mode !== undefined && { mode: r.mode, modeValue: r.modeValue! }) })), modes),
    };
  }
  const resolved: Json = {};
  for (const [path, r] of Object.entries(d.resolved)) {
    const { cells, ...rest } = r;
    // a cell at a brand value other than the default is the brand's; the default brand's is the root's with the brand left out
    resolved[path] = { ...rest, cells: atBrandDefault(cells.filter((c) => c.scope === undefined), generated, model).map((c) => ({ ...(c.modes !== undefined && { modes: c.modes }), value: core.spell(c.colour, "oklch"), ...(c.own !== undefined && { own: c.own }) })) };
  }
  return {
    data: { prefix, layer: layerNames(1).find((n) => /^refract\.scopes\.runtime$/.test(n))!, rootSize: ctx.rootSize, modes, ...(brand !== undefined && { brand, brands: brandsData(model, core, ctx, full, modes, generated, wide, seedTokens, tokens) }), scopes, seeds: d.seeds, tokens, resolved, ladders: laddersOf(model, d.ladders), scales: Object.fromEntries(Object.entries(scales).map(([p, x]) => [p, withoutSamePins(x)])) },
    functions: d.functions.map((f) => f.name),
  };
}

/** The text of a token's base as a declaration for a mode value no mode has, when the root prints another. */
const baseRecord = (base: { mode: string; text: string } | undefined, records: readonly DeclRecord[]): Decl[] => (base === undefined || records.some((r) => r.mode === undefined && r.value === base.text) ? [] : [{ value: base.text, mode: base.mode, modeValue: "" }]);

/** The `Seeds` type: the seed paths as the nested partial raw theme (a group's `base` may also be written as the group itself). */
function seedsType(keys: readonly string[], typeOf: (k: string) => string): string {
  interface Node {
    own?: string;
    kids: Map<string, Node>;
  }
  const root: Node = { kids: new Map() };
  for (const k of keys) {
    let n = root;
    for (const part of k.split(".")) {
      if (!n.kids.has(part)) n.kids.set(part, { kids: new Map() });
      n = n.kids.get(part)!;
    }
    n.own = typeOf(k);
  }
  const print = (n: Node, indent: string): string => {
    const lines = [...n.kids].map(([name, kid]) => {
      const group = kid.kids.get("base");
      const body = kid.kids.size === 0 ? kid.own! : `{\n${print(kid, indent + "  ")}\n${indent}}`;
      return `${indent}${JSON.stringify(name)}?: ${group?.own !== undefined && group.kids.size === 0 ? `${group.own} | ` : ""}${body};`;
    });
    return lines.join("\n");
  };
  return `export interface Seeds {\n${print(root, "  ")}\n}`;
}

/** What the module's functions take, for the `.d.ts` (a function's name is what its unit exports). */
const SIGNATURES: Readonly<Record<string, string>> = {
  normalize: "(colour: Colour, seed?: boolean) => Colour",
  ladder: "(seed: Colour, l: number, c: number, h: number) => Colour",
  parseColour: "(text: string) => Colour | undefined",
  ladderLightness: "(label: number, anchor: number, lightness: number, neutral: boolean) => number",
  alpha: "(colour: Colour, opacity: number) => Colour",
  contrast: '(background: Colour | readonly Colour[], candidates: readonly Colour[], method?: "wcag2" | "apca") => { index: number; best: number; second: number }',
  adjust: "(colour: Colour, dials: { l?: number; c?: number; h?: number }) => Colour",
  shift: "(colour: Colour, points: number) => Colour",
  modular: "(base: number, ratio: number, exponent: number, precision: number) => number",
  multiples: "(base: number, factor: number, precision?: number) => number",
};

/** The shape of `data`, written once for the `.d.ts`: what the entries hold, as the data prints them. */
const DATA_TYPES = (brands: boolean, widths: boolean, fluid: boolean): readonly string[] => [
  "/** `value`: the colour there. Left out where the token's `text` at these `modes` says it, and in a brand where it follows from the brand's seeds. */",
  "export interface Cell { modes?: Record<string, string | boolean>; value?: string; own?: { fn: string; source: string; [key: string]: unknown } }",
  "export interface Step { fn: string; args: unknown[] }",
  "interface ResolvedBase { source: string; cells: Cell[] }",
  "/** A cell's `own`: how the colour is made there, when not as the entry says. */",
  "export type Resolved =",
  '  | (ResolvedBase & { fn: "ladder"; label?: number; l?: number; c?: number; h?: number; pin?: true; anchor?: true | number })',
  '  | (ResolvedBase & { fn: "ladder"; pin: string })',
  "  | (ResolvedBase & { fn: string; args: unknown[] })",
  '  | (ResolvedBase & { fn: "chain"; steps: Step[] });',
  "export interface Seed { token: string | null; value?: string | number; px?: number; unit?: string | null; min?: number; max?: number; live?: true }",
  '/** A token\'s printed text: one for every mode value, or one level for each mode of the token\'s `dep`, in that order. `""` is the text of the mode\'s default value, and of every value that is not named. When all are named, `""` is the text where no mode has a value (no page shows it; a ladder picks its anchor from it). */',
  "export type Text = string | { [value: string]: Text };",
  "/** `cells`: the text in each combination of modes, where a scale pins a step or a structured value holds worked-out colours ([text, the colour's key in `resolved`, text, …]). `off`: the sheet leaves this token out (tokens: used). retheme works it out and never writes it. `seed`: an entry of `seeds` has it as its `token`. */",
  "/** `variable` is not in the file's literal: the module fills it in from `names` when it loads. */",
  'export interface TokenData { variable: string; form: "seed" | "value" | "expression"; seed?: true; dep: string[]; text: Text; vary?: string[]; scale?: string; ' + (widths ? "kept?: { modes?: Record<string, string | boolean> }[]; " : "") + 'cells?: { modes?: Record<string, string | boolean>; v?: string | string[] }[]; off?: true; brand?: true' + (fluid ? "; /** A size that runs between two others, in each combination of modes: [small, large, from, to, follow]. */ fluid?: { modes?: Record<string, string | boolean>; line?: (string | number)[] }[]" : "") + ' }',
  'export interface Scale { curve: string; base: string; ratio?: string; unit: string | null; ' + (widths ? "value?: number | string; " : "") + 'px?: number; precision?: number; steps: Record<string, number>; ' + (fluid ? 'fluid?: Fluid; ' : '') + 'at?: Record<string, number | string>; cells?: { modes: Record<string, string | boolean>; value?: number' + (widths ? " | string" : "") + '; curve?: string; ratio?: number; steps?: Record<string, number>; precision?: number; ' + (fluid ? 'fluid?: Fluid | null; ' : '') + 'at?: Record<string, number | string> }[] }',
  ...(fluid ? ["/** The large end and the range of a scale that grows with the width (px). */", 'export interface Fluid { base?: number; ratio?: number; from: number; to: number; follow?: "container" }'] : []),
  ...(brands
    ? [
        "/** What a brand changes: an entry replaces the theme's of the same key (null: the brand does not derive that colour); a value that follows from the brand's seeds is not held. */",
        "export interface BrandData { selector?: string; seeds?: Record<string, Seed>; tokens?: Record<string, Partial<TokenData>>; resolved?: Record<string, Resolved | null>; ladders?: Record<string, { anchor?: number; row?: \"chromatic\" | \"neutral\"; free?: number[]; live?: true }>; scales?: Record<string, Scale> }",
      ]
    : []),
  "export interface Data {",
  "  prefix: string;",
  "  layer: string;",
  "  rootSize: number;",
  "  modes: Record<string, { attribute: string; values: (string | boolean)[]; default: string | boolean; toggles: [string | boolean, string][]; selectors: [string | boolean, string][]; sets?: [string | boolean, string[]][]; bind?: Record<string, string> }>;",
  "  brand?: string;",
  ...(brands ? ["  brands: Record<Brand, BrandData>;"] : []),
  "  scopes: Record<string, { attribute: string; value: string; depth: number }>;",
  "  seeds: Record<string, Seed>;",
  "  /** How a variable begins, by how its token's path does: the module fills in `variable` from it. */",
  "  names: Record<string, string>;",
  "  tokens: Record<string, TokenData>;",
  "  resolved: Record<string, Resolved>;",
  "  ladders: Record<string, { curve: string; anchor?: number; row?: \"chromatic\" | \"neutral\"; free?: number[]; live?: true }>;",
  "  scales: Record<string, Scale>;",
  ...(widths ? ["  /** Each width a token's value changes at, narrowest first: its media condition, and the entries that are another from there to the next one. */", `  widths: [string, Partial<Pick<Data, "seeds" | "tokens" | "resolved" | "scales"${brands ? ' | "brands"' : ""}>>][];`] : []),
  "}",
];


/**
 * The derivations module: `export const data` (the data above), the JS forms of only the functions the data uses (core prints them as self-contained source: nothing is imported), and
 * `retheme` (its source is `retheme-source.ts`, printed as it is, reading the module's own `data` and the table of functions printed above it) and `retheme.apply` (its source is `retheme-apply-source.ts`; part 2). Plain ESM, then its `.d.ts`.
 */
export function derivationsModule(model: ThemeModel, core: Core, ctx: PrintContext, block: Block, full: Block = block): { js: string; dts: string } | undefined {
  const made = derivationData(model, core, ctx, block, full);
  const d = model.derivations;
  if (made === undefined || d === undefined) return undefined;
  // a theme whose seeds have no dependent, at any width, has nothing to retheme: no module
  if (Object.keys(d.scales).length === 0 && !Object.values(d.tokens).some((t) => t.dep.length > 0) && [d, ...(d.widths ?? []).map((w) => w.model.derivations!)].every((x) => Object.keys(x.resolved).length === 0)) return undefined;
  const all = d.functions.flatMap((f) => f.exports);
  // the module exports what a page can use; the parser and the ladder's lightness stay inside it (retheme's own reading of a seed)
  const names = all.filter((n) => n !== "parseColour" && n !== "ladderLightness");
  const hasTable = (k: string): boolean => {
    const t = seedOf(k).token;
    return t != null && ((made.data.tokens as Record<string, { dep: string[] }>)[t]?.dep.length ?? 0) > 0;
  };
  const seedType = (k: string): string => {
    const s = seedOf(k);
    const one = s.unit === undefined && typeof s.value === "string" ? "string" : s.px !== undefined || typeof s.value === "number" || (typeof s.value === "string" && s.unit !== null) ? "number | string" : "string";
    return hasTable(k) ? `${one} | [${one}, ${one}]` : one;
  };
  const brandData = (made.data.brands ?? {}) as Record<string, { seeds?: Readonly<Record<string, DerivationSeed>> }>;
  const brands = Object.keys(brandData);
  // a token that is a seed in a brand only (the theme points it at another) is a path the call takes with that brand
  const seedOf = (k: string): DerivationSeed => d.seeds[k] ?? brands.map((b) => brandData[b]!.seeds?.[k]).find((x) => x !== undefined)!;
  const seedKeys = [...new Set([...Object.keys(d.seeds), ...brands.flatMap((b) => Object.keys(brandData[b]!.seeds ?? {}))])].sort();
  const widths = (made.data as Json)["widths"] !== undefined;
  const fluid = JSON.stringify(made.data).includes('"fluid":');
  const code = brands.length > 0 ? (widths ? RETHEME_BRANDS_WIDTHS_SOURCE : RETHEME_BRANDS_SOURCE) : widths ? RETHEME_WIDTHS_SOURCE : RETHEME_SOURCE;
  const apply = brands.length > 0 ? RETHEME_APPLY_BRANDS_SOURCE : RETHEME_APPLY_SOURCE;
  const js = [
    "// The derivations of this theme (generated by refract: do not edit). It imports nothing, so a stray or missing copy of refract can't break it; load it only where `retheme` is used.",
    `export const data = ${JSON.stringify(made.data)};`,
    NAMES_SOURCE,
    ...d.functions.map((f) => `\n${PRINTED_MIN[hashOf(f.source)] ?? f.source}`),
    ...(fluid ? [`\n${PRINTED_MIN[hashOf(FLUID_SOURCE)] ?? FLUID_SOURCE}`] : []),
    ...(names.length > 0 ? [`\nexport { ${names.join(", ")} };`] : []),
    `\n// every function above by name: the one place retheme looks them up\nconst functions = { ${[...all, ...(fluid ? ["fluid"] : [])].join(", ")} };`,
    `\n${(PRINTED_MIN[hashOf(code)] ?? code).replace(/^function retheme/m, "export function retheme")}`,
    `\n${PRINTED_MIN[hashOf(apply)] ?? apply}`,
    "",
  ].join("\n");
  const dts = [
    "// The types of derivations.js (generated by refract: do not edit).",
    "export interface Colour { l: number; c: number; h: number; alpha: number }",
    "/** The derivation data: seeds by raw path, every token with its variable and its text in each mode, how each colour made from another follows from it, the ladders and the scales. */",
    ...DATA_TYPES(brands.length > 0, widths, fluid),
    "export declare const data: Data;",
    "/** The seeds of this theme, as the partial raw theme a child theme writes (nested; a dotted key throws): what `retheme` takes. A pair is [the mode's default value, its other value]; one value replaces both, with a brand too. */",
    seedsType(seedKeys, seedType),
    ...names.map((n) => `export declare const ${n}: ${SIGNATURES[n] ?? "(...args: never[]) => unknown"};`),
    "export interface Rethemed { css: string; vars: Record<string, string> }",
    "/** Re-declares seeds at runtime: `seeds` is a partial raw theme, nested as a child theme writes it (a dotted key throws); `css` is one `@layer refract.scopes.runtime` block for the selector (the theme root by default) and must load after `theme.css` (which names the layer), `vars` the live seeds no mode re-declares, for an inline style. A path that is not a seed throws. */",
    ...(brands.length > 0
      ? [
          `export type Brand = ${brands.map((b) => JSON.stringify(b)).join(" | ")};`,
          "/** With `brand`, the rules hold on an element with that brand's attribute and below it, inside `selector`, and every token reads what a build gives with the same seeds written in the brand; other brands and the page outside stay as they are. A call does not know the others: repeat the seeds of the page's call in it. */",
        ]
      : []),
    `export declare function retheme(seeds: Seeds, options?: { selector?: string${brands.length > 0 ? "; brand?: Brand" : ""} }): Rethemed;`,
    "export declare namespace retheme {",
    "  /** Writes `retheme(seeds)` into a stylesheet the page adopts: a document is S = `:root`, an element is marked and is S. Returns a function that removes the sheet and the mark; a second `apply` on one target replaces the first. Needs a document (throws in Node). Warns once in development for a seed outside sRGB and for an applied element inside another. */",
    ...(brands.length > 0 ? ["  /** With `brand`: a sheet for that brand, beside the target's sheet without one and its sheets for other brands. */"] : []),
    `  function apply(target: Document | Element, seeds: Seeds${brands.length > 0 ? ", options?: { brand?: Brand }" : ""}): () => void;`,
    "}",
    "",
  ].join("\n");
  return { js, dts };
}
