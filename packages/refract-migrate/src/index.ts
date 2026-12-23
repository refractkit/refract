// `@refractkit/migrate` (step 215a): `refract migrate` as functions. `migrate(raw01, options)` is the pure transform, `runMigrate(args, { cwd, stdout, stderr })` the command, `renderReport` the report writer.
// @experimental until M2.1.
export { DEFAULT_DELTA_E, MigrateUsageError, migrate, migrateWith } from "./migrate.js";
export type { MigrateOptions, MigrateResult } from "./migrate.js";
export { CLASSES_FILE, REPORT_FILE, runMigrate, themeText } from "./cli.js";
export type { MigrateCliOptions } from "./cli.js";
export { orderItems, renderReport, sectionOf } from "./report.js";
export type { ReportInput } from "./report.js";
export { loadInput, themeOf } from "./load.js";
export { PASSES, TOKEN_DOMAINS, carry, domains, externals, paletteRenames, references, renamesOf, values } from "./passes/index.js";
export { ITEM_KINDS } from "./types.js";
export type { AxisClass, AxisMap, ColourChange, ComponentAxes, Ctx, ItemKind, Pass, ReportItem } from "./types.js";
export { AXIS_KEYS, JACCARD, SCALES, checkAxes, componentsOf, draftAxes, modeRegistry, nearest } from "./axes.js";
export type { Draft, DraftOptions } from "./axes.js";
export { CALL_SITE_ROWS, SCAN_ROWS, callSitesIn, scanText } from "./call-sites.js";
export type { CallSiteHit, CallSiteRow, ScanNames, ScanRow } from "./call-sites.js";
export { expandBraces, expandGlobs, manifestFactsOf, scan, variableRenames } from "./scan.js";
export type { ManifestFacts, ScanInput, ScanResult } from "./scan.js";
export { coverage } from "./coverage.js";
export type { CoverageInput, CoverageRow } from "./coverage.js";
export { fileMoves, oldFileNames, wroteName } from "./files.js";
export { CAP, compareWinners, firstWhere, generalLines } from "./winners.js";
export type { WinnerItem } from "./winners.js";
export type { PlanRule, WinnerPlan } from "./types.js";
