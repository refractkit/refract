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
  /** The part's CSS selector for scripts: `.<anchor>[<attribute>="<value>"]`. */
  selector(props?: Props | null): string;
  readonly varies: Readonly<Record<string, readonly string[]>>;
}
/** An instance part: no props; its class is typed for the child it sits on. */
export type InstanceHelper<Class> = { (props?: PartProps | null): PartResult & { readonly className: Class } } & PartHelper<PartProps, never>;
