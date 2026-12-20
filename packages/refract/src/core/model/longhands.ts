// The one shorthand/longhand table (ADR 0007 decisions 5 and 7; plan M1.T6.S2; spec docs/steps/159-m1-t6-s0-output-shapes.md §3, D10–D12, D20, P8, F2, F3).
// `resolve()` splits values by its rows (`split`); the responsive pass and the paint checks compare by horizontal-tb sets (`overlapsHorizontal`, Q941);
// compose, refract-css's forced colors, the atomic grouping and the override warnings read `overlaps` (D20). Properties are camelCase, as the model holds
// them. Public beside `compose` on the adapter's `core` (tier 2, decision 161-2): `core.longhandsOf`, `core.overlaps`, `core.twinsOf`.

/** One shorthand: its direct sub-properties (one level, in CSS value order for `box`/`pair`), how `resolve()` splits a literal, and what it resets but cannot set. @experimental */
export interface ShorthandRow {
  readonly longhands: readonly string[];
  /** `box` 1–4 values, `pair` 1–2, `stroke` width/style/color pieces, `whole` never split (a later one resets its longhands). */
  readonly split: "box" | "pair" | "stroke" | "whole";
  /** Properties the shorthand resets to their initial value but cannot set (`border` → `borderImage`, `font` → `fontFeatureSettings`). */
  readonly resets?: readonly string[];
}

const rows: Record<string, ShorthandRow> = {};
const row = (names: readonly string[], longhands: (n: string) => string[], split: ShorthandRow["split"], resets?: string[]): void => {
  for (const n of names) rows[n] = { longhands: longhands(n), split, ...(resets && { resets }) };
};
const SIDES = ["Top", "Right", "Bottom", "Left"];
const PHYS = ["top", "right", "bottom", "left"];
const LOG = ["InlineStart", "InlineEnd", "BlockStart", "BlockEnd"];
const STROKE = ["Width", "Style", "Color"];
const BOXES = ["padding", "margin", "scrollPadding", "scrollMargin"];
const words = (s: string): string[] => s.split(" ");
const pre = (p: string, s: string): string[] => words(s).map((x) => p + x);

row(BOXES, (n) => SIDES.map((s) => n + s), "box");
row(["inset"], () => PHYS, "box");
row(STROKE.map((s) => `border${s}`), (n) => SIDES.map((s) => `border${s}${n.slice(6)}`), "box");
// physical, as CSS's border-radius is (159 F2)
row(["borderRadius"], () => pre("border", "TopLeftRadius TopRightRadius BottomRightRadius BottomLeftRadius"), "box");
row([...BOXES, "inset"].flatMap((p) => [`${p}Inline`, `${p}Block`]), (n) => [`${n}Start`, `${n}End`], "pair");
for (const d of ["Inline", "Block"]) for (const s of STROKE) rows[`border${d}${s}`] = { longhands: [`border${d}Start${s}`, `border${d}End${s}`], split: "pair" };
row(["gap", "gridGap"], () => ["rowGap", "columnGap"], "pair");
// the legacy aliases: one longhand each
row(["gridRowGap", "gridColumnGap"], (n) => [`${n[4]!.toLowerCase()}${n.slice(5)}`], "whole");
row(["overflow", "overscrollBehavior"], (n) => [`${n}X`, `${n}Y`], "pair");
row(["placeItems", "placeContent", "placeSelf"], (n) => [`align${n.slice(5)}`, `justify${n.slice(5)}`], "pair");
row(["border"], (n) => STROKE.map((s) => n + s), "stroke", ["borderImage"]);
row([...SIDES, ...LOG, "Inline", "Block"].map((s) => `border${s}`).concat("outline", "columnRule"), (n) => STROKE.map((s) => n + s), "stroke");
const W: Record<string, string> = {
  borderImage: "Source Slice Width Outset Repeat",
  background: "Color Image Position Size Repeat Attachment Origin Clip",
  backgroundPosition: "X Y",
  fontVariant: "Caps Numeric Ligatures EastAsian Alternates Position Emoji",
  textDecoration: "Line Style Color Thickness",
  transition: "Property Duration TimingFunction Delay Behavior",
  listStyle: "Type Position Image",
  gridTemplate: "Rows Columns Areas",
  textEmphasis: "Style Color",
  maskBorder: "Source Slice Width Outset Repeat Mode",
  fontSynthesis: "Weight Style SmallCaps Position",
  offset: "Position Path Distance Rotate Anchor",
  scrollTimeline: "Name Axis",
  viewTimeline: "Name Axis Inset",
  positionTry: "Order Fallbacks",
  textBox: "Trim Edge",
};
for (const [n, s] of Object.entries(W)) row([n], () => pre(n, s), "whole");
row(["font"], () => pre("font", "Style Variant Weight Stretch Size").concat("lineHeight", "fontFamily"), "whole", pre("font", "SizeAdjust Kerning OpticalSizing VariationSettings FeatureSettings LanguageOverride"));
row(["flex"], () => pre("flex", "Grow Shrink Basis"), "whole");
row(["flexFlow"], () => pre("flex", "Direction Wrap"), "whole");
row(words("animation"), () => pre("animation", "Name Duration TimingFunction Delay IterationCount Direction FillMode PlayState"), "whole", pre("animation", "Timeline RangeStart RangeEnd"));
// whole, not pair: `entry 10%` and `auto 100px` are one value each (decision 161-1)
row(["animationRange"], () => pre("animationRange", "Start End"), "whole");
row(["containIntrinsicSize"], () => pre("containIntrinsic", "Width Height"), "whole");
row(["gridArea"], () => pre("grid", "RowStart ColumnStart RowEnd ColumnEnd"), "whole");
row(["gridRow", "gridColumn"], (n) => [`${n}Start`, `${n}End`], "whole");
row(["grid"], () => pre("grid", "TemplateRows TemplateColumns TemplateAreas AutoRows AutoColumns AutoFlow"), "whole");
row(["whiteSpace"], () => ["whiteSpaceCollapse", "textWrapMode"], "whole");
row(["textWrap"], () => pre("textWrap", "Mode Style"), "whole");
row(["mask"], () => pre("mask", "Image Mode Repeat Position Clip Origin Size Composite"), "whole", ["maskBorder"]);
row(["columns"], () => ["columnWidth", "columnCount"], "whole");
row(["container"], () => ["containerName", "containerType"], "whole");
// `all`: a marker; `overlaps` treats it as meeting every property but `direction`, `unicodeBidi` and custom properties
row(["all"], () => [], "whole");

/** The table (spec 159 §3.3). @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
export const SHORTHANDS: Readonly<Record<string, ShorthandRow>> = rows;

/** Every property a property reaches through every level of the table (its longhands, theirs, and what it resets), itself not included. */
export function descendants(property: string): string[] {
  const r = rows[property];
  return r === undefined ? [] : [...r.longhands, ...(r.resets ?? [])].flatMap((p) => [p, ...descendants(p)]);
}
/** No row splits it further. @experimental */
export const isLeaf = (property: string): boolean => rows[property] === undefined;

// ---- logical ↔ physical (D20)
/** A family: its logical members, its physical ones, and per direction the physical index of each logical member in horizontal-tb. */
type Family = readonly [readonly string[], readonly string[], readonly number[], readonly number[]];
const SIDE4 = [3, 1, 0, 2];
const SIDE4R = [1, 3, 0, 2];
const FAMILIES: Family[] = [
  ...BOXES.map((p): Family => [LOG.map((l) => p + l), SIDES.map((s) => p + s), SIDE4, SIDE4R]),
  [LOG.map((l) => `inset${l}`), PHYS, SIDE4, SIDE4R],
  ...STROKE.map((s): Family => [LOG.map((l) => `border${l}${s}`), SIDES.map((x) => `border${x}${s}`), SIDE4, SIDE4R]),
  [pre("border", "StartStartRadius StartEndRadius EndStartRadius EndEndRadius"), rows["borderRadius"]!.longhands, [0, 1, 3, 2], [1, 0, 2, 3]],
  ...["", "min", "max"].map((m): Family => {
    const c = (s: string) => (m === "" ? s[0]!.toLowerCase() + s.slice(1) : m + s);
    return [[c("InlineSize"), c("BlockSize")], [c("Width"), c("Height")], [0, 1], [0, 1]];
  }),
  ...["overflow", "overscrollBehavior"].map((p): Family => [[`${p}Inline`, `${p}Block`], [`${p}X`, `${p}Y`], [0, 1], [0, 1]]),
  [["containIntrinsicInlineSize", "containIntrinsicBlockSize"], rows["containIntrinsicSize"]!.longhands, [0, 1], [0, 1]],
];

/** The other spelling of a longhand in a horizontal writing mode (`paddingInlineStart` ↔ `paddingLeft` in `ltr`, `borderStartEndRadius` ↔ `borderTopLeftRadius` in `rtl`); empty for any other property. @experimental */
export function twinsOf(longhand: string, dir: "ltr" | "rtl"): readonly string[] {
  const out: string[] = [];
  for (const [l, p, ltr, rtl] of FAMILIES) {
    const at = dir === "rtl" ? rtl : ltr;
    const i = l.indexOf(longhand);
    if (i >= 0) out.push(p[at[i]!]!);
    const j = p.indexOf(longhand);
    if (j >= 0) out.push(l[at.indexOf(j)]!);
  }
  return out;
}
/** A logical member meets every physical one of its family and back, in any writing mode (D20: conservative). */
const anyMode = (p: string): string[] => FAMILIES.flatMap(([l, ph]) => (l.includes(p) ? ph : ph.includes(p) ? l : []));

const LONGHANDS = new Map<string, ReadonlySet<string>>();
/**
 * Every longhand a property sets or resets, through every level of the table, with the property itself and each one's other spellings: a logical side or
 * size meets every physical one it can map to in any writing mode (D20). Two properties overlap by `overlaps`, not by intersecting two of these sets (two
 * logical sides share every physical one, and never overlap). `all` is a marker: use `overlaps`. @experimental
 */
export function longhandsOf(property: string): ReadonlySet<string> {
  let s = LONGHANDS.get(property);
  if (s === undefined) {
    const own = [property, ...descendants(property)];
    LONGHANDS.set(property, (s = new Set([...own, ...own.flatMap(anyMode)])));
  }
  return s;
}
const HORIZONTAL = new Map<string, ReadonlySet<string>>();
/** The longhands a property sets or resets with their horizontal-tb twins in both directions (no vertical writing mode): the responsive pass's and the paint checks' set (Q941). */
export function horizontalOf(property: string): ReadonlySet<string> {
  let s = HORIZONTAL.get(property);
  if (s === undefined) {
    const own = [property, ...descendants(property)];
    HORIZONTAL.set(property, (s = new Set([...own, ...own.flatMap((p) => [...twinsOf(p, "ltr"), ...twinsOf(p, "rtl")])])));
  }
  return s;
}
const UNRESET = new Set(["direction", "unicodeBidi"]);
const meetsAll = (a: string, b: string): boolean | undefined => {
  if (a !== "all" && b !== "all") return undefined;
  const o = a === "all" ? b : a;
  return !UNRESET.has(o) && !o.startsWith("--");
};
const meetsBy = (set: (p: string) => ReadonlySet<string>) => (a: string, b: string): boolean => {
  const all = meetsAll(a, b);
  if (all !== undefined) return all;
  const meets = (x: string, y: string): boolean => [x, ...descendants(x)].some((p) => set(y).has(p));
  return meets(a, b) || meets(b, a);
};
/** Whether two properties set a common longhand in some writing mode (`outline` and `outlineOffset` do not; `marginInlineStart` and `marginLeft` do; `all` meets any but `direction`, `unicodeBidi` and custom properties). @experimental */
export const overlaps: (a: string, b: string) => boolean = meetsBy(longhandsOf);
/** `overlaps` in horizontal-tb only (`paddingInlineStart` meets `paddingLeft` and `paddingRight`, not `paddingTop`): the responsive pass and the paint checks (Q941). */
export const overlapsHorizontal: (a: string, b: string) => boolean = meetsBy(horizontalOf);
