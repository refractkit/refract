import type * as types from "../_part.js";
import buttonClass from "../../components/button.js";

export type ButtonProps = types.Axes<typeof buttonClass.root> & { /** CSS properties of the families the theme's utilities list, by token name; none listed, none taken. */ overrides?: types.Overrides<typeof buttonClass.root> | undefined; /** The parent's part that sits on this component. */ instance?: never | undefined };
export declare const Button: types.PartComponent<"button", ButtonProps>;

export type ButtonIconProps = types.Axes<typeof buttonClass.icon> & { /** CSS properties of the families the theme's utilities list, by token name; none listed, none taken. */ overrides?: types.Overrides<typeof buttonClass.icon> | undefined };
export declare const ButtonIcon: types.PartComponent<"span", ButtonIconProps>;
