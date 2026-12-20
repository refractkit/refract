import type { PartHelper, PartProps, PartResult, SizeMode, ThemeMode, ToneMode } from "../_runtime.js";

export type ButtonKind = "solid" | "soft" | "outline";
export type ButtonPosition = "none" | "first" | "middle" | "last";

export interface ButtonRootProps extends PartProps {
  kind?: ButtonKind | undefined;
  position?: ButtonPosition | undefined;
}
/** A class an instance part returned for this child (none exists in this theme; the type is the contract). */
export type ButtonInstanceClass = string & { readonly __instanceOf: "button" };
export interface ButtonOverrides {
  // The utility families the theme lists would be keys here (none in this theme), so only `instance` exists.
  instance?: ButtonInstanceClass | undefined;
}

declare const button: {
  (props?: ButtonRootProps | null, overrides?: ButtonOverrides): PartResult;
  readonly root: PartHelper<ButtonRootProps, ButtonOverrides>;
  readonly icon: PartHelper<PartProps, ButtonOverrides>;
  readonly $axes: {
    readonly kind: { readonly attribute: "data-df-button-kind"; readonly values: readonly ButtonKind[]; readonly default: "solid"; readonly parts: readonly ["root"] };
    readonly position: { readonly attribute: "data-df-button-position"; readonly values: readonly ButtonPosition[]; readonly default: "none"; readonly parts: readonly ["root"] };
  };
  readonly $modes: { readonly theme: readonly ThemeMode[]; readonly tone: readonly ToneMode[]; readonly size: readonly SizeMode[] };
  $part(name: "root"): PartHelper<ButtonRootProps, ButtonOverrides>;
  $part(name: "icon"): PartHelper<PartProps, ButtonOverrides>;
};
export default button;
