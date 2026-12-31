import type { Interpolation, RuleSet } from "styled-components";

/** Keeps the block around from choosing the props, as `css` does: without it they are `any` inside the block. */
type Fixed<Props> = [Props][Props extends unknown ? 0 : never];
/** Wraps its block in the helper's query or selectors. */
export interface BlockTag {
  <Props extends object = object>(strings: TemplateStringsArray, ...values: Interpolation<Props>[]): RuleSet<Fixed<Props>>;
}
/** `.query` is the condition alone, for `matchMedia` or a query of your own. */
export interface QueryTag extends BlockTag {
  readonly query: string;
}
export interface ModeTag extends BlockTag {
  /** The form for the top level of a `createGlobalStyle` block. */
  readonly global: BlockTag;
  /** The selector that sets the value; it doesn't ask which value is in force. */
  readonly selector: string;
}
export interface StateTag extends BlockTag {
  /** The selector alone, without hover's media query. */
  readonly selector: string;
}

/** The theme's breakpoints, with the edges of its own rules: `up` from the breakpoint, `down` below it, `only` up to the next one, `between` from the first up to the second. `widths` are in px. */
export declare const media: { readonly up: (name: never) => QueryTag; readonly down: (name: never) => QueryTag; readonly only: (name: never) => QueryTag; readonly between: (from: never, to: never) => QueryTag; readonly widths: {} };

/** The theme's containers: `up` and `down` query one by its sizes, `establish` is the declaration that makes an element one, `anchor` the class that does. */
export declare const container: {};

/** `mode.<mode>.<value>` applies its block where the value is in force: the nearest element that sets the mode wins. `.global` is for the top level of a global style, `.selector` sets the value. */
export declare const mode: { readonly "theme": { readonly "light": ModeTag; readonly "dark": ModeTag }; readonly "tone": { readonly "accent": ModeTag; readonly "neutral": ModeTag; readonly "danger": ModeTag }; readonly "size": { readonly "sm": ModeTag; readonly "md": ModeTag; readonly "lg": ModeTag } };

/** `state.<state>` applies its block in the state, as the theme's parts have it, at a real pseudo-class's specificity. `.selector` is the selector alone. */
export declare const state: { readonly "first": StateTag; readonly "last": StateTag; readonly "only": StateTag; readonly "odd": StateTag; readonly "even": StateTag; readonly "empty": StateTag; readonly "link": StateTag; readonly "visited": StateTag; readonly "target": StateTag; readonly "placeholderShown": StateTag; readonly "required": StateTag; readonly "optional": StateTag; readonly "autofill": StateTag; readonly "hover": StateTag; readonly "focus": StateTag; readonly "focusVisible": StateTag; readonly "focusWithin": StateTag; readonly "active": StateTag; readonly "current": StateTag; readonly "checked": StateTag; readonly "indeterminate": StateTag; readonly "selected": StateTag; readonly "expanded": StateTag; readonly "open": StateTag; readonly "pressed": StateTag; readonly "invalid": StateTag; readonly "userInvalid": StateTag; readonly "readOnly": StateTag; readonly "disabled": StateTag };

/** The colour with its alpha replaced by `a` (a number or a percentage), as relative colour: Chrome 131, Safari 18, Firefox 133. */
export declare const alpha: (colour: string, a: number | `${number}%` | `${string}(${string})`) => string;

/** `pct` of `a` mixed into `b`, as `color-mix()` in oklch: Chrome 111, Safari 16.2, Firefox 113. */
export declare const mix: (a: string, b: string, pct?: `${number}%` | `${string}(${string})`) => string;
