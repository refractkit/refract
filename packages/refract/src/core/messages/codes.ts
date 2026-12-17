// The one registry of message codes (conventions C5–C7): code -> { level, area, doc }. A test fails on any
// emitted code that is not registered. The config's `messages` map may change a level later (C40).
import type { Level } from "./message.js";

/** C6's closed list; a new area is a spec edit. */
export const AREAS = ["shape", "ref", "name", "condition", "cascade", "value", "merge", "build", "adapter", "config", "project", "lint", "cli"] as const;
export type Area = (typeof AREAS)[number];

export interface CodeInfo {
  level: Level;
  area: Area;
  /** The site's rule anchor (A0011.3); `#<code>` until the site exists. */
  doc: string;
}

const code = (level: Level, area: Area, name: string): CodeInfo => ({ level, area, doc: `#${area}.${name}` });

export const CODES = {
  "shape.wrong-form": code("error", "shape", "wrong-form"),
  "shape.missing-key": code("error", "shape", "missing-key"),
  "shape.unknown-key": code("error", "shape", "unknown-key"),
  "shape.near-key": code("warning", "shape", "near-key"),
  "shape.out-of-range": code("error", "shape", "out-of-range"),
  "shape.pattern": code("error", "shape", "pattern"),
  "shape.function-value": code("error", "shape", "function-value"),
  "shape.no-branch": code("error", "shape", "no-branch"),
  "shape.not-json": code("error", "shape", "not-json"),
  "name.reserved": code("error", "name", "reserved"),
  "name.invalid": code("error", "name", "invalid"),
  "name.clash": code("error", "name", "clash"),
  "name.kebab-property": code("error", "name", "kebab-property"),
  "name.css-case": code("error", "name", "css-case"),
  "name.custom-property": code("error", "name", "custom-property"),
  "shape.old-spelling": code("error", "shape", "old-spelling"),
  "shape.empty": code("error", "shape", "empty"),
  "shape.too-deep": code("error", "shape", "too-deep"),
  "ref.alias-in-ts": code("error", "ref", "alias-in-ts"),
  "ref.alias-form": code("error", "ref", "alias-form"),
  "value.derivation-place": code("error", "value", "derivation-place"),
  "value.local-place": code("error", "value", "local-place"),
  "condition.one-spelling": code("error", "condition", "one-spelling"),
  "condition.place": code("error", "condition", "place"),
} as const satisfies Record<string, CodeInfo>;

export type Code = keyof typeof CODES;
