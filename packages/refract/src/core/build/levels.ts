// One message list (ADR 0001 decision 12; conventions C40): dedupe, effective levels, order. Pure functions over messages; the build calls them after each stage.
import { CODES } from "../messages/codes.js";
import type { Level, Message } from "../messages/index.js";
import { NOT_YET_CODE } from "../messages/not-yet.js";
import { inDocumentOrder } from "../model/validate-refs.js";
import { formatPath } from "../schema/index.js";
import { hasOwn } from "../is-obj.js";

/** A message's identity across level changes and clones. */
export const messageKey = (m: Message): string => JSON.stringify([m.code, m.path, m.problem, m.fix ?? "", m.theme ?? ""]);

export type MessageLevel = "off" | Level;

/** The table check of a mode value runs in the registry and again in the token walk: one fault, one message, the registry's (it names the declaring entry). */
const ONCE_PER_PATH: readonly string[] = ["build.mode-value-unknown", "build.mode-unknown"];

/**
 * One fault, one message: the same code, path, problem and theme from two stages appears once (the first is kept); a literal-path message wins
 * over the shape check's pattern message at the same path (the shape check and the literal pass say it once each way); the out-of-list mode table
 * check, which two stages run, is reported once per path.
 */
export function dedupe(messages: readonly Message[]): Message[] {
  const literalPaths = new Set(messages.filter((m) => m.code === "ref.literal-path").map((m) => m.path));
  const seen = new Set<string>();
  const out: Message[] = [];
  for (const m of messages) {
    if (m.code === "shape.pattern" && literalPaths.has(m.path)) continue;
    const key = ONCE_PER_PATH.includes(m.code) ? JSON.stringify([m.code, m.path, m.theme ?? ""]) : messageKey(m);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(m);
  }
  return out;
}

export interface LevelRules {
  /** The theme's `messages` map (the config's with the entry's laid over it). */
  map: Readonly<Record<string, MessageLevel>>;
  /** `additions: "error"` is `{ "merge.addition": "error" }` (C40). */
  additions?: "note" | "error";
  /** `budget.strict: true` is `{ "build.budget": "error" }` (C40). */
  budgetStrict?: boolean;
  /** The run's `--strict`: every not-yet warning is an error, over the map. */
  strict?: boolean;
}

/** The map with the two short forms in it. A short form and a map entry that disagree are `config.message-level`, an error (C40). */
export function levelMap(rules: LevelRules): { map: Record<string, MessageLevel>; messages: Message[] } {
  const map: Record<string, MessageLevel> = { ...rules.map };
  const messages: Message[] = [];
  const short = (form: string, code: string): void => {
    const written = rules.map[code];
    if (written !== undefined && written !== "error")
      messages.push({
        code: "config.message-level",
        level: CODES["config.message-level"].level,
        path: formatPath(["messages", code]),
        problem: `messages sets ${code} to "${written}", and ${form} sets it to "error"`,
        fix: `remove one of them: ${form} is the short form of ${code}: "error"`,
      });
    map[code] = "error";
  };
  if (rules.additions === "error") short('additions: "error"', "merge.addition");
  if (rules.budgetStrict === true) short("budget.strict: true", "build.budget");
  return { map, messages };
}

/**
 * The effective level of each message. A code registered as an error can't be lowered, nor a message its source gave as an error (an adapter's
 * report, whatever level it declared, or a rule raised to one); `"off"` drops the message; `strict` raises the not-yet warnings
 * to errors over the map. A message's own level (a rule raised it at its source, as `additions: "error"` does) is kept when no map entry applies.
 */
export function effectiveLevels(messages: readonly Message[], map: Readonly<Record<string, MessageLevel>>, strict = false): Message[] {
  const out: Message[] = [];
  for (const m of messages) {
    const registered = (CODES as Record<string, { level: Level } | undefined>)[m.code]?.level;
    const wanted = hasOwn(map, m.code) ? map[m.code] : undefined;
    let level: MessageLevel = m.level;
    // a `build.budget` note says a budget has nothing to count, so nothing is over: `budget.strict` (or the map) never makes it a failure
    const nothingOver = m.code === "build.budget" && m.level === "note" && wanted === "error";
    if (wanted !== undefined && registered !== "error" && m.level !== "error" && !nothingOver) level = wanted;
    if (strict && m.code === NOT_YET_CODE) level = "error"; // over the map, even an "off" (C40)
    if (level === "off") continue;
    out.push(level === m.level ? m : { ...m, level });
  }
  return out;
}

/**
 * Document order for the theme's messages (`inDocumentOrder`). A message about the config or an adapter instance is not a place in the theme (its path
 * is a config path), so `outside` names those by key: the config's lead, the adapters' trail.
 */
export function sortMessages(theme: unknown, messages: readonly Message[], outside: { config: ReadonlySet<string>; adapters: ReadonlySet<string> }): Message[] {
  const config = messages.filter((m) => outside.config.has(messageKey(m)));
  const adapters = messages.filter((m) => outside.adapters.has(messageKey(m)));
  const rest = messages.filter((m) => !config.includes(m) && !adapters.includes(m));
  return [...config, ...inDocumentOrder(theme, rest), ...adapters];
}
