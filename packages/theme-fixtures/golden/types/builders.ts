// M0.T9.S4 item 10 (Q214): the TS condition helpers of ADR 0004 decision 8, as plain functions that return today's
// long form (`{ if: …, css }`), so the JSON written from a theme is the same as before. TS/JS sugar only: the JSON is
// the canonical form (decision 8). Not part of the P7 stand-in (types/stand-in.ts stays unchanged).
// Names in decision 8: hover, focusVisible, aria, axis, mode, at, has, within, and. Not named there, added here
// because the theme needs them (listed in TRACE S4-10): active, off, env.
import { defineTheme as standInDefineTheme, ref } from "./stand-in.ts";
import type { RawThemeStandIn } from "./stand-in.ts";

export { ref };

export type Condition = Record<string, unknown>;
export type Content = { css?: Record<string, unknown>; vars?: Record<string, unknown>; use?: string[]; value?: unknown };

/** `on(condition, content)`: one `when` entry. */
export const on = (condition: Condition, content: Content) => ({ if: condition, ...content });

// state conditions
export const hover: Condition = { state: "hover" };
export const active: Condition = { state: "active" };
export const focusVisible: Condition = { state: "focus-visible" };
export const off: Condition = { state: "off" };
// the other condition families
export const aria = (name: string): Condition => ({ aria: name });
export const axis = (values: Record<string, string>): Condition => ({ axis: values });
export const mode = (values: Record<string, string>): Condition => ({ mode: values });
export const at = (breakpoint: string): Condition => ({ at: breakpoint });
export const env = (name: string): Condition => ({ env: name });
export const within = (part: string, state: Condition): Condition => ({ within: { part, ...state } });
/** A combination: the keys of every condition in one object, in the order given. */
export const and = (...conditions: Condition[]): Condition => Object.assign({}, ...conditions);

/** `defineTheme` as ADR 0006 decision 6 describes it: types the object and injects `format: 2`. */
export const defineTheme = (raw: Omit<RawThemeStandIn, "format">): RawThemeStandIn =>
  standInDefineTheme({ format: 2, ...raw });
