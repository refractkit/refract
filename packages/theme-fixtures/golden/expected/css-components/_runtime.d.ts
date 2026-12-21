// The types the component modules share, printed once beside `_runtime.js` (ADR 0005 decision 4).
export type ThemeMode = "light" | "dark";
export type ToneMode = "accent" | "neutral" | "danger";
export type SizeMode = "sm" | "md" | "lg";

/** The registry modes: set with the `scope({ … })` spread, not on a helper. */
export interface ModeValues {
  theme?: ThemeMode | undefined;
  tone?: ToneMode | undefined;
  size?: SizeMode | undefined;
}
/** Props any part helper takes: its axes. Registry modes go in the `scope({ … })` spread. */
export interface PartProps {
  /** Added after the part's own classes. */
  className?: string | false | null | undefined;
}
/** A value or a breakpoint map: `base` is the plain attribute, a breakpoint writes its own even for the default value; `selector()` uses `base`. */
export type Responsive<Value, Breakpoint extends string> = Value | { readonly [At in "base" | Breakpoint]?: Value | undefined };
export type PartResult = { className: string } & { readonly [attribute: `data-${string}`]: string };
export interface PartHelper<Props, Overrides> {
  (props?: Props | null, overrides?: Overrides): PartResult;
  readonly anchor: string;
  readonly className: string;
  readonly attributes: readonly string[];
  /** What the part varies by state or axis (the override warning's input): filled in development, empty in a production bundle (Q1035). */
  readonly varies: Readonly<Record<string, readonly string[]>>;
}
/** An instance part: no props; its class is typed for the child it sits on. */
export type InstanceHelper<Class> = { (props?: PartProps | null): PartResult & { readonly className: Class } } & PartHelper<PartProps, never>;

// The functions `index.js` re-exports or `createHelpers` returns.
/** A part's helper as `createHelpers` builds it from data: the props are not typed (the data is read at run time). */
export interface DataPart { (props?: { readonly [prop: string]: unknown } | null, overrides?: { instance?: string | { readonly className: string } | undefined }): PartResult; readonly anchor: string; readonly className: string; readonly attributes: readonly string[] }
/** A component from data: callable as its root; the parts, `$axes`, `$modes` and `$part` are on it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DataComponent = DataPart & { readonly [part: string]: any };
/** What `portalProps` and `apply` need of a DOM element (a real `Element` fits; no DOM lib is required). */
/** What `portalProps` reads of the trigger: the nearest element with an attribute. */
export interface Trigger {
  closest(selector: string): { getAttribute(name: string): string | null } | null;
}
export interface Host extends Trigger {
  closest(selector: string): Host | null;
  getAttribute(name: string): string | null;
  readonly classList: { add(...names: string[]): void };
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}
/** What `scope()`, `elements.<name>()` and a part helper return: an optional class and `data-*` attributes; `toAttrs`, `toHtml` and `apply` take it. */
export type ScopeAttributes = { readonly className?: string } & { readonly [attribute: `data-${string}`]: string };
/** `scope` from data: a brand name, or an object of `brand` and mode values (not typed: the data is read at run time). */
export type DataScopeInput = string | { readonly [name: string]: string | boolean | undefined };
/** A structure's helper (ADR 0005 decision 8): props only, no overrides and no `varies`. */
export interface StructureHelper<Props> {
  (props?: Props | null): PartResult;
  readonly anchor: string;
  readonly className: string;
  readonly attributes: readonly string[];
}
export interface Helpers {
  readonly components: { readonly [component: string]: DataComponent };
  scope(input?: DataScopeInput): ScopeAttributes;
  portalHost(options?: { scope?: string | undefined; modes?: DataScopeInput | undefined }): ScopeAttributes;
  portalProps(trigger: Trigger | null): ScopeAttributes;
  lookup<T>(map: { readonly [name: string]: T }, name: string): T | undefined;
  selector(helper: DataPart, props?: { readonly [prop: string]: unknown } | null): string;
  toAttrs(result: ScopeAttributes): { class?: string } & { readonly [attribute: `data-${string}`]: string };
  toHtml(result: ScopeAttributes): string;
  apply(element: Host, result: ScopeAttributes): void;
}
/** The same helpers from the data of `manifest.json` (ADR 0005 decision 5), for script tags, several themes in one bundle and micro-frontends. */
export declare const createHelpers: (manifest: object) => Helpers;
export declare const lookup: Helpers["lookup"];
export declare const toAttrs: Helpers["toAttrs"];
export declare const toHtml: Helpers["toHtml"];
export declare const apply: Helpers["apply"];
/** A part's CSS selector for scripts: `selector(button.root, { kind: "solid" })` is `.<class>[<attribute>="solid"]` (a default value also matches no attribute; a component is its root part). */
export declare function selector<Props>(part: { (props?: Props | null, ...rest: never[]): PartResult }, props?: Props | null): string;
