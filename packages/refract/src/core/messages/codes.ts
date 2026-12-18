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
  /** A message with this code may carry an `edit` (`--fix`, ADR 0011 decision 10). */
  fixable?: true;
}

const code = (level: Level, area: Area, name: string, fixable?: true): CodeInfo => ({ level, area, doc: `#${area}.${name}`, ...(fixable && { fixable }) });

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
  "ref.unknown-token": code("error", "ref", "unknown-token"),
  "ref.literal-path": code("error", "ref", "literal-path", true),
  "ref.literal-var": code("error", "ref", "literal-var", true),
  "ref.literal-braced": code("warning", "ref", "literal-braced", true),
  "ref.relative": code("error", "ref", "relative"),
  "ref.group": code("error", "ref", "group"),
  "ref.unknown-mixin": code("error", "ref", "unknown-mixin"),
  "ref.unknown-state": code("error", "ref", "unknown-state"),
  "ref.local-unset": code("error", "ref", "local-unset"),
  "ref.unknown-variable": code("error", "ref", "unknown-variable"),
  "value.kind-mismatch": code("error", "value", "kind-mismatch"),
  "value.derivation-place": code("error", "value", "derivation-place"),
  "value.local-place": code("error", "value", "local-place"),
  "condition.one-spelling": code("error", "condition", "one-spelling"),
  "condition.place": code("error", "condition", "place"),
  "build.mode-bind-default": code("error", "build", "mode-bind-default"),
  "build.mode-bind-overlap": code("note", "build", "mode-bind-overlap"),
  "build.mode-bind-query": code("error", "build", "mode-bind-query"),
  "build.mode-default-unknown": code("error", "build", "mode-default-unknown"),
  "build.mode-on-off-mixed": code("error", "build", "mode-on-off-mixed"),
  "build.mode-scheme-twice": code("error", "build", "mode-scheme-twice"),
  "build.mode-scheme-value": code("error", "build", "mode-scheme-value"),
  "build.mode-values-missing": code("error", "build", "mode-values-missing"),
  "build.mode-on-off-key": code("error", "build", "mode-on-off-key"),
  "build.state-member": code("error", "build", "state-member"),
  "build.state-cycle": code("error", "build", "state-cycle"),
  "build.mode-value-unknown": code("error", "build", "mode-value-unknown"),
  "build.breakpoint-zero": code("warning", "build", "breakpoint-zero"),
  "build.breakpoint-unknown": code("error", "build", "breakpoint-unknown"),
  "build.container-unknown": code("error", "build", "container-unknown"),
  "build.implied": code("note", "build", "implied"),
  "build.state-core": code("error", "build", "state-core"),
  "build.state-as": code("error", "build", "state-as"),
  "build.mode-unknown": code("error", "build", "mode-unknown"),
  "build.token-base-missing": code("error", "build", "token-base-missing"),
  "build.token-cell-twice": code("error", "build", "token-cell-twice"),
  "build.token-combination": code("error", "build", "token-combination"),
  "build.token-mode-adds": code("error", "build", "token-mode-adds"),
  "build.token-pair": code("error", "build", "token-pair"),
  "build.token-width-tie": code("error", "build", "token-width-tie"),
  "merge.format-changed": code("error", "merge", "format-changed"),
  "merge.external-changed": code("error", "merge", "external-changed"),
  "merge.extends-cycle": code("error", "merge", "extends-cycle"),
  "merge.extends-unresolved": code("error", "merge", "extends-unresolved"),
  "merge.removed-read": code("error", "merge", "removed-read"),
  "merge.removed-condition": code("note", "merge", "removed-condition"),
  "merge.additions": code("note", "merge", "additions"),
  "merge.addition": code("note", "merge", "addition"),
  "merge.hidden-base": code("warning", "merge", "hidden-base"),
  "merge.container-size": code("error", "merge", "container-size"),
  "merge.replace-nothing": code("note", "merge", "replace-nothing"),
  "merge.scoped-brands": code("error", "merge", "scoped-brands"),
  "merge.null-missing": code("warning", "merge", "null-missing"),
  "merge.remove-missing": code("warning", "merge", "remove-missing"),
  "config.no-config": code("note", "config", "no-config"),
  "config.two-files": code("error", "config", "two-files"),
  "config.load-failed": code("error", "config", "load-failed"),
  "config.adapter-option": code("error", "config", "adapter-option"),
  "config.adapter-unchecked": code("note", "config", "adapter-unchecked"),
  "config.selector": code("error", "config", "selector"),
  "config.link-package": code("error", "config", "link-package"),
  "config.atomic-files": code("error", "config", "atomic-files"),
  "config.unknown-theme": code("error", "config", "unknown-theme"),
  "config.message-code": code("error", "config", "message-code"),
  "config.message-level": code("error", "config", "message-level"),
  "config.message-unknown": code("warning", "config", "message-unknown"),
  "config.not-supported-yet": code("warning", "config", "not-supported-yet"),
  "config.prefix-fallback": code("note", "config", "prefix-fallback"),
  "config.prefix-needed": code("error", "config", "prefix-needed"),
  "config.theme-name-needed": code("error", "config", "theme-name-needed"),
  "config.scoped-output": code("error", "config", "scoped-output"),
  "config.shared-output": code("error", "config", "shared-output"),
  "config.shared-alias": code("error", "config", "shared-alias"),
  "config.alias-with-link": code("warning", "config", "alias-with-link"),
  "config.unknown-only": code("error", "config", "unknown-only"),
  "config.legacy-option": code("error", "config", "legacy-option"),
} as const satisfies Record<string, CodeInfo>;

export type Code = keyof typeof CODES;
