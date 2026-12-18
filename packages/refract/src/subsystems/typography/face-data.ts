// The font faces of a theme, normalised for the model's context (the typography `fontFaces` setting hands this to core; ADR 0002 decision 9 "Font faces", Q674): one entry per family, the
// four written forms (one line, a face, a list, `{ faces, fallback }`) made one shape, with the defaults filled and the format and MIME
// type read off the file extension. The input is a merged raw theme that passed the grammar, so the shape rules are not repeated.
// What a family is checked against (the tokens that name it, the weights that use it) is the typography check's; the fallback face
// appended to the stacks is typography's tokens hook.
import { formatPath, isPlain } from "../../core/schema/index.js";
import type { FontFace, FontFallback, FontFamilyFaces, FontFormat, Mut } from "../../core/model/types.js";

type Dict = Record<string, unknown>;

const FORMATS: Readonly<Record<string, { format: FontFormat; type: string }>> = {
  woff2: { format: "woff2", type: "font/woff2" },
  woff: { format: "woff", type: "font/woff" },
  ttf: { format: "truetype", type: "font/ttf" },
  otf: { format: "opentype", type: "font/otf" },
};
/** The format and MIME type of a font file, from the extension of its path (a query or fragment is dropped); undefined for any other. */
export function fontFileInfo(src: string): { format: FontFormat; type: string } | undefined {
  const path = src.replace(/[?#].*$/, "");
  const dot = path.lastIndexOf(".");
  if (dot < 0 || path.indexOf("/", dot) >= 0) return undefined;
  return FORMATS[path.slice(dot + 1).toLowerCase()];
}

/** The format of a font `data:` URL, from its MIME type (`data:font/woff2;base64,…`). */
const MIME: Readonly<Record<string, FontFormat>> = { "font/woff2": "woff2", "application/font-woff2": "woff2", "font/woff": "woff", "application/font-woff": "woff", "font/ttf": "truetype", "font/sfnt": "truetype", "application/x-font-ttf": "truetype", "font/otf": "opentype", "application/x-font-opentype": "opentype" };
const dataFormat = (src: string): FontFormat | undefined => MIME[/^data:([^;,]*)/i.exec(src)?.[1]?.toLowerCase() ?? ""];
const isData = (src: string): boolean => /^data:/i.test(src);

const METRICS = ["sizeAdjust", "ascentOverride", "descentOverride", "lineGapOverride"] as const;
function fallbackOf(v: unknown, family: string): FontFallback | undefined {
  if (!isPlain(v) || typeof v["local"] !== "string") return undefined;
  const out: Mut<FontFallback> = { family: `${family} Fallback`, local: v["local"] };
  for (const k of METRICS) if (typeof v[k] === "string") out[k] = v[k] as string;
  return out;
}

function faceOf(v: unknown): FontFace | undefined {
  const o: Dict | undefined = typeof v === "string" ? { src: v } : isPlain(v) ? v : undefined;
  if (o === undefined) return undefined;
  const src = typeof o["src"] === "string" ? [o["src"]] : Array.isArray(o["src"]) ? (o["src"] as unknown[]).filter((x): x is string => typeof x === "string") : [];
  if (src.length === 0) return undefined;
  const info = src.map((s) => (isData(s) ? undefined : fontFileInfo(s)));
  const first = info[0];
  const face: Mut<FontFace> = {
    src: src.map((url, i) => ({ url, format: info[i]?.format ?? dataFormat(url) ?? null })),
    weight: o["weight"] === undefined ? "400" : String(o["weight"]),
    display: typeof o["display"] === "string" ? o["display"] : "swap",
  };
  for (const k of ["style", "stretch", "unicodeRange"] as const) if (typeof o[k] === "string") face[k] = o[k] as string;
  if (o["preload"] === true && !isData(src[0]!)) face.preload = { href: src[0]!, ...(first && { type: first.type }), crossorigin: "anonymous" };
  return face;
}

/** The written `typography.fontFaces` of a merged theme as the context's list: a family with no usable face is left out. */
export function buildFontFaces(written: unknown): FontFamilyFaces[] {
  if (!isPlain(written)) return [];
  const out: FontFamilyFaces[] = [];
  for (const [family, entry] of Object.entries(written)) {
    if (entry === null || entry === undefined || family.startsWith("$")) continue;
    // `{ faces, fallback }`; a single face may carry the family's `fallback` itself
    const withFaces = isPlain(entry) && "faces" in entry;
    const list = withFaces ? entry["faces"] : entry;
    const fallback = isPlain(entry) ? fallbackOf(entry["fallback"], family) : undefined;
    const faces = (Array.isArray(list) ? list : [list]).map(faceOf).filter((f): f is FontFace => f !== undefined);
    if (faces.length === 0) continue;
    out.push({ family, faces, ...(fallback && { fallback }), source: formatPath(["typography", "fontFaces", family]) });
  }
  return out;
}
