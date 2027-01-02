// Padding and the build summary's mode fields (ADR 0003 decision 4, ADR 0011 decision 10, Q529, Q791-Q794). A mode is padded when `pad: true`, or by default when it is user-flipped (not `flip: false`), is not the
// theme mode (the one that declares `scheme`), and its own table gives a token of a kind without `fold` (a non-colour token) a value, in the theme or in any brand (the union, Q794); `pad: false` turns it off.
// The summary lists the user-flipped modes, and a `flip: false` mode that `pad: true` pads (Q-F12).
import type { LiveTree } from "./live.js";
import type { ClassStrings, CssSummary } from "./size.js";
import type { AdapterFloor } from "../output/adapter.js";
import type { Context, ModeInfo, ThemeModel, Token } from "../model/types.js";

export interface ModeReport {
  /** Whether the mode prints padding. */
  padded: boolean;
  /** Why it is padded; absent when it is not: `non-colour` (a non-colour token's own table, the default rule) or `pad` (`pad: true`). */
  why?: "non-colour" | "pad";
  /** The tokens of a kind without `fold` whose own table (in the theme or a brand) gives the mode a value. */
  nonColourTokens: string[];
  /** The padding declarations the mode prints over its value blocks: n(n-1)/2 for n values (an on/off mode has 1); 0 when not padded. A guard against a long ladder. */
  padLines: number;
}
/** What `build()` reports beside `messages`: the mode fields so far. */
export interface BuildSummary {
  /** What the class strings cost; present when an adapter printed `strategy: "atomic"`. */
  classStrings?: ClassStrings;
  modes: Record<string, ModeReport>;
  /** The live trees: one per live seed or `{ external }` / `{ var }` source, with the tokens in its closure. */
  live: LiveTree[];
  /** The brand-mode brands, in written order: per brand the tokens it changes. Empty without brand mode. */
  brands: BrandReport[];
  /** The islands, in written order: per island its depth and the tokens its root block re-declares. Empty without islands. */
  scopes: ScopeReport[];
  /** `true` when brand mode is used: a brand change rebuilds the main sheet. Absent without brand mode; the CLI owns the sentence. */
  brandRebuildsMain?: true;
  /** The derivations module the build printed (core measures the file an adapter marks `role: "derivations"`): its file as `<instance>/<path>`, raw bytes, and gzip bytes when the caller gave `gzipSize` (the CLI does, gzip -9). Absent when no instance printed one. */
  derivations?: { file: string; raw: number; gzip?: number };
  /** Each CSS instance's main sheet (`theme.css` and the component files): rules, raw bytes, and gzip and brotli when the caller counts them. Absent when no instance printed CSS. */
  css?: CssSummary[];
  /** Per CSS instance whose `tokens` is `"used"`: the tokens it left out. Absent when every instance printed every token. */
  trimmed?: TrimReport[];
  /** Per CSS instance whose utility classes the scan of the project's files chose: how many it printed. Absent with no scan, or when the theme has no `utilities`. */
  classes?: ClassReport[];
  /** The browser floor of what the CSS-family instances printed: per browser the lowest version, and in `by` the feature that set each line (`"base"` when none went beyond the base). Absent when no instance states one (JSON, DTCG). */
  floor?: AdapterFloor;
}

/** One instance's token trimming: `kept` of `total` tokens printed, `tokens` the left-out paths in the model's order. */
export interface TrimReport {
  instance: string;
  kept: number;
  total: number;
  tokens: string[];
}

/** One instance's utility classes: `kept` of `total` printed. `noneIn`: the scan read this many files and none uses the theme (no class, variable or import of it), so every class printed. */
export interface ClassReport {
  instance: string;
  kept: number;
  total: number;
  noneIn?: number;
  /** The utility families the component helpers carry override code for. Absent when every class prints: they carry all. */
  overrides?: readonly string[];
}

/** One island's report (its file's data: `ThemeModel.scope` holds the rest). */
export interface ScopeReport {
  name: string;
  /** N of `refract.scopes.dN`. */
  depth: number;
  /** The tokens the island's root block re-declares, in the model's order. */
  tokens: string[];
  /** The brand mode's default value the island's scope element also carries; absent without brand-mode brands. */
  resets?: { mode: string; value: string };
  /** The islands it does not extend: placed inside one of them it mixes the two (a dev warning, the HTML lint). */
  notExtended?: string[];
}

/** One brand-mode brand's report (islands are not listed: they print files of their own). */
export interface BrandReport {
  name: string;
  route: "mode";
  /** The tokens the brand changes: its own values and tables that differ, and every token whose value under the brand differs from the theme's under any combination of the other modes (what depends on them), in the model's order. */
  tokens: string[];
}

/** The theme mode: the one mode that declares `scheme`. */
export const isThemeMode = (m: ModeInfo): boolean => m.kind === "values" && m.scheme !== undefined;

/** The modes' reports over the theme's tokens and every brand's; `folds` says whether a kind folds (colours). */
export function reportModes(model: ThemeModel, folds: (kind: string) => boolean, brands: readonly (readonly Token[])[] = []): { padded: Record<string, ModeReport>; summary: Record<string, ModeReport> } {
  const padded: Record<string, ModeReport> = {};
  const summary: Record<string, ModeReport> = {};
  const all = [model.tokens, ...brands];
  for (const [name, info] of Object.entries(model.context.modes)) {
    const nonColour = info.generated === true ? [] : [...new Set(all.flatMap((ts) => ts.filter((t) => !folds(t.kind) && t.overrides.some((o) => o.condition.mode !== undefined && name in o.condition.mode)).map((t) => t.path)))];
    const userFlipped = info.flip !== false;
    const why = info.pad === true ? "pad" : userFlipped && !isThemeMode(info) && info.pad !== false && nonColour.length > 0 ? "non-colour" : undefined;
    const n = info.kind === "values" ? info.values.length : 2;
    const report: ModeReport = { padded: why !== undefined, ...(why !== undefined && { why }), nonColourTokens: nonColour, padLines: why !== undefined ? (n * (n - 1)) / 2 : 0 };
    if (why !== undefined) padded[name] = report;
    if (userFlipped || why !== undefined) summary[name] = report;
  }
  return { padded, summary };
}

/** The context with `padded` set on the modes that print padding. */
export function withPadding(context: Context, padded: Readonly<Record<string, ModeReport>>): Context {
  if (Object.keys(padded).length === 0) return context;
  return { ...context, modes: Object.fromEntries(Object.entries(context.modes).map(([n, m]) => [n, n in padded ? { ...m, padded: true as const } : m])) };
}
