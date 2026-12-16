export type ButtonKind = "solid" | "soft" | "outline";
export type ButtonPosition = "none" | "first" | "middle" | "last";
export type ThemeMode = "light" | "dark";
export type ToneMode = "accent" | "neutral" | "danger";
export type SizeMode = "sm" | "md" | "lg";

/** The registry modes: set with the `scope({ … })` spread, not on a helper. */
export interface ModeValues {
  theme?: ThemeMode;
  tone?: ToneMode;
  size?: SizeMode;
}
/** Props any part helper takes: its axes. Registry modes go in the `scope({ … })` spread. */
export interface ModeProps {
  /** Extra classes, added after the part's own (never replacing it). */
  className?: string;
}
export interface ButtonRootProps extends ModeProps {
  kind?: ButtonKind;
  position?: ButtonPosition;
}
/** A class an instance part returned for this child (none exists in this theme; the type is the contract). */
export type ButtonInstanceClass = string & { readonly __instanceOf: "button" };
export interface ButtonOverrides {
  // The utility families the theme lists would be keys here (none in this theme), so only `instance` exists.
  instance?: ButtonInstanceClass;
}
export type PartResult = { className: string } & { readonly [attribute: `data-${string}`]: string };

export interface PartHelper<Props> {
  (props?: Props, overrides?: ButtonOverrides): PartResult;
  readonly anchor: string;
  readonly className: string;
  readonly attributes: readonly string[];
  /** The part's CSS selector for scripts: `.df-button[data-df-button-kind="soft"]`. */
  selector(props?: Props): string;
  readonly varies: Readonly<Record<string, readonly string[]>>;
}

declare const button: {
  readonly root: PartHelper<ButtonRootProps>;
  readonly icon: PartHelper<ModeProps>;
  readonly $axes: {
    readonly kind: { readonly attribute: "data-df-button-kind"; readonly values: readonly ButtonKind[]; readonly default: "solid"; readonly parts: readonly ["root"] };
    readonly position: { readonly attribute: "data-df-button-position"; readonly values: readonly ButtonPosition[]; readonly default: "none"; readonly parts: readonly ["root"] };
  };
  readonly $modes: { readonly theme: readonly ThemeMode[]; readonly tone: readonly ToneMode[]; readonly size: readonly SizeMode[] };
  $part(name: "root"): PartHelper<ButtonRootProps>;
  $part(name: "icon"): PartHelper<ModeProps>;
};
export default button;
