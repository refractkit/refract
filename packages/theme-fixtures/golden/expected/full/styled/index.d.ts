import type { StyledComponent } from "styled-components";
import type { FunctionComponent, ReactNode, JSX } from "react";
import type { ModeProps, ButtonKind, ButtonPosition } from "../components/button.js";

export { modes, scope, elements, portalHost, portalProps } from "../index.js";
export type { ScopeName, Attributes } from "../index.js";
import type { ScopeName } from "../index.js";

/** The layer-order statement every component block and GlobalStyle starts with (ADR 0010 decision 3). */
export declare const LAYERS: string;

/** The theme lists no utility family, so `overrides` has no key to give: `{}` is its only value (ADR 0007 decision 7). */
export type NoOverrides = Readonly<Record<string, never>>;

/** Props a styled button takes: its own axes, `overrides` and, on a root, `instance` (ADR 0010 decision 3). */
export interface ButtonProps {
  kind?: ButtonKind;
  position?: ButtonPosition;
  overrides?: NoOverrides;
  /** An instance part that names this component; none exists in this theme, so the union is `never` (ADR 0005 decision 4). */
  instance?: ButtonInstanceName;
}
export interface ButtonIconProps {
  overrides?: NoOverrides;
}
/** The instance parts that name `button`: none in this theme. */
export type ButtonInstanceName = never;

export declare const Button: StyledComponent<"button", ButtonProps>;
export declare const ButtonIcon: StyledComponent<"span", ButtonIconProps>;
export declare const GlobalStyle: FunctionComponent<object>;
export declare const buttonStyles: { readonly root: import("styled-components").RuleSet<object>; readonly icon: import("styled-components").RuleSet<object> };

/** Registry modes on any element: `<Modes theme="dark" as="main">`. */
export declare const Modes: (props: ModeProps & { as?: keyof JSX.IntrinsicElements; children?: ReactNode } & Record<string, unknown>) => JSX.Element;
/** A scope's markup form on an element: `<Scope name="blue">`. */
export declare const Scope: (props: { name: ScopeName; as?: keyof JSX.IntrinsicElements; children?: ReactNode } & Record<string, unknown>) => JSX.Element;

export interface ThemeTree {
  readonly colors: {
    readonly neutral: {
      readonly "50": string;
      readonly "100": string;
      readonly "200": string;
      readonly "300": string;
      readonly "400": string;
      readonly "500": string;
      readonly "600": string;
      readonly "700": string;
      readonly "750": string;
      readonly "800": string;
      readonly "900": string;
      readonly DEFAULT: string;
      readonly "ink-6": string;
      readonly "ink-10": string;
    };
    readonly violet: {
      readonly "50": string;
      readonly "100": string;
      readonly "200": string;
      readonly "300": string;
      readonly "400": string;
      readonly "500": string;
      readonly "600": string;
      readonly "700": string;
      readonly "750": string;
      readonly "800": string;
      readonly "900": string;
      readonly DEFAULT: string;
    };
    readonly blue: {
      readonly "50": string;
      readonly "100": string;
      readonly "200": string;
      readonly "300": string;
      readonly "400": string;
      readonly "500": string;
      readonly "600": string;
      readonly "700": string;
      readonly "800": string;
      readonly "900": string;
      readonly "950": string;
      readonly DEFAULT: string;
    };
    readonly red: {
      readonly "50": string;
      readonly "100": string;
      readonly "200": string;
      readonly "300": string;
      readonly "400": string;
      readonly "500": string;
      readonly "600": string;
      readonly "700": string;
      readonly "800": string;
      readonly "900": string;
      readonly "950": string;
      readonly DEFAULT: string;
    };
    readonly white: string;
    readonly accent: {
      readonly DEFAULT: string;
      readonly hover: string;
      readonly pressed: string;
      readonly subtle: string;
      readonly "subtle-hover": string;
      readonly "subtle-pressed": string;
      readonly text: string;
      readonly on: string;
    };
    readonly danger: {
      readonly DEFAULT: string;
      readonly hover: string;
      readonly pressed: string;
      readonly subtle: string;
      readonly "subtle-hover": string;
      readonly "subtle-pressed": string;
      readonly text: string;
      readonly on: string;
    };
    readonly surface: {
      readonly DEFAULT: string;
      readonly raised: string;
      readonly inverse: string;
      readonly "inverse-hover": string;
      readonly "inverse-pressed": string;
    };
    readonly text: {
      readonly DEFAULT: string;
      readonly secondary: string;
    };
    readonly border: string;
    readonly focus: string;
    readonly tone: {
      readonly DEFAULT: string;
      readonly "fill-hover": string;
      readonly "fill-pressed": string;
      readonly "on-fill": string;
      readonly tint: string;
      readonly "tint-hover": string;
      readonly "tint-pressed": string;
      readonly text: string;
      readonly line: string;
    };
  };
  readonly typography: {
    readonly fontFamily: {
      readonly DEFAULT: string;
      readonly mono: string;
    };
    readonly fontWeight: {
      readonly DEFAULT: number;
      readonly medium: number;
      readonly semibold: number;
    };
    readonly lineHeight: {
      readonly DEFAULT: number;
      readonly snug: number;
    };
    readonly fontSize: {
      readonly DEFAULT: string;
      readonly px: number;
      readonly ratio: number;
      readonly xs: string;
      readonly sm: string;
      readonly md: string;
      readonly lg: string;
      readonly xl: string;
      readonly "2xl": string;
      readonly control: string;
    };
  };
  readonly layout: {
    readonly spacing: {
      readonly DEFAULT: string;
      readonly "2xs": string;
      readonly xs: string;
      readonly sm: string;
      readonly md: string;
      readonly lg: string;
      readonly xl: string;
      readonly "2xl": string;
      readonly "control-x": string;
      readonly "control-y": string;
      readonly "control-gap": string;
    };
    readonly sizes: {
      readonly DEFAULT: string;
      readonly "control-sm": string;
      readonly "control-md": string;
      readonly "control-lg": string;
      readonly control: string;
    };
  };
  readonly borders: {
    readonly radius: {
      readonly DEFAULT: string;
      readonly sm: string;
      readonly md: string;
      readonly lg: string;
      readonly full: string;
      readonly control: string;
    };
    readonly width: {
      readonly DEFAULT: string;
      readonly thin: string;
      readonly thick: string;
    };
  };
  readonly effects: {
    readonly opacity: {
      readonly DEFAULT: number;
      readonly disabled: number;
    };
    readonly shadow: {
      readonly DEFAULT: string;
      readonly sm: string;
      readonly focus: string;
    };
  };
  readonly animation: {
    readonly duration: {
      readonly DEFAULT: string;
      readonly fast: string;
    };
    readonly easing: string;
  };
  readonly scopes: {
    readonly blue: {
      readonly colors: {
        readonly accent: {
          readonly DEFAULT: string;
          readonly hover: string;
          readonly pressed: string;
          readonly subtle: string;
          readonly "subtle-hover": string;
          readonly "subtle-pressed": string;
          readonly text: string;
        };
        readonly focus: string;
        readonly tone: {
          readonly DEFAULT: string;
          readonly "fill-hover": string;
          readonly "fill-pressed": string;
          readonly tint: string;
          readonly "tint-hover": string;
          readonly "tint-pressed": string;
          readonly text: string;
          readonly line: string;
        };
      };
      readonly effects: {
        readonly shadow: {
          readonly focus: string;
        };
      };
    };
  };
}
export interface VarsTree {
  readonly colors: {
    readonly neutral: {
      readonly "50": string;
      readonly "100": string;
      readonly "200": string;
      readonly "300": string;
      readonly "400": string;
      readonly "500": string;
      readonly "600": string;
      readonly "700": string;
      readonly "750": string;
      readonly "800": string;
      readonly "900": string;
      readonly DEFAULT: string;
      readonly "ink-6": string;
      readonly "ink-10": string;
    };
    readonly violet: {
      readonly "50": string;
      readonly "100": string;
      readonly "200": string;
      readonly "300": string;
      readonly "400": string;
      readonly "500": string;
      readonly "600": string;
      readonly "700": string;
      readonly "750": string;
      readonly "800": string;
      readonly "900": string;
      readonly DEFAULT: string;
    };
    readonly blue: {
      readonly "50": string;
      readonly "100": string;
      readonly "200": string;
      readonly "300": string;
      readonly "400": string;
      readonly "500": string;
      readonly "600": string;
      readonly "700": string;
      readonly "800": string;
      readonly "900": string;
      readonly "950": string;
      readonly DEFAULT: string;
    };
    readonly red: {
      readonly "50": string;
      readonly "100": string;
      readonly "200": string;
      readonly "300": string;
      readonly "400": string;
      readonly "500": string;
      readonly "600": string;
      readonly "700": string;
      readonly "800": string;
      readonly "900": string;
      readonly "950": string;
      readonly DEFAULT: string;
    };
    readonly white: string;
    readonly accent: {
      readonly DEFAULT: string;
      readonly hover: string;
      readonly pressed: string;
      readonly subtle: string;
      readonly "subtle-hover": string;
      readonly "subtle-pressed": string;
      readonly text: string;
      readonly on: string;
    };
    readonly danger: {
      readonly DEFAULT: string;
      readonly hover: string;
      readonly pressed: string;
      readonly subtle: string;
      readonly "subtle-hover": string;
      readonly "subtle-pressed": string;
      readonly text: string;
      readonly on: string;
    };
    readonly surface: {
      readonly DEFAULT: string;
      readonly raised: string;
      readonly inverse: string;
      readonly "inverse-hover": string;
      readonly "inverse-pressed": string;
    };
    readonly text: {
      readonly DEFAULT: string;
      readonly secondary: string;
    };
    readonly border: string;
    readonly focus: string;
    readonly tone: {
      readonly DEFAULT: string;
      readonly "fill-hover": string;
      readonly "fill-pressed": string;
      readonly "on-fill": string;
      readonly tint: string;
      readonly "tint-hover": string;
      readonly "tint-pressed": string;
      readonly text: string;
      readonly line: string;
    };
  };
  readonly typography: {
    readonly fontFamily: {
      readonly DEFAULT: string;
      readonly mono: string;
    };
    readonly fontWeight: {
      readonly DEFAULT: string;
      readonly medium: string;
      readonly semibold: string;
    };
    readonly lineHeight: {
      readonly DEFAULT: string;
      readonly snug: string;
    };
    readonly fontSize: {
      readonly DEFAULT: string;
      readonly px: string;
      readonly ratio: string;
      readonly xs: string;
      readonly sm: string;
      readonly md: string;
      readonly lg: string;
      readonly xl: string;
      readonly "2xl": string;
      readonly control: string;
    };
  };
  readonly layout: {
    readonly spacing: {
      readonly DEFAULT: string;
      readonly "2xs": string;
      readonly xs: string;
      readonly sm: string;
      readonly md: string;
      readonly lg: string;
      readonly xl: string;
      readonly "2xl": string;
      readonly "control-x": string;
      readonly "control-y": string;
      readonly "control-gap": string;
    };
    readonly sizes: {
      readonly DEFAULT: string;
      readonly "control-sm": string;
      readonly "control-md": string;
      readonly "control-lg": string;
      readonly control: string;
    };
  };
  readonly borders: {
    readonly radius: {
      readonly DEFAULT: string;
      readonly sm: string;
      readonly md: string;
      readonly lg: string;
      readonly full: string;
      readonly control: string;
    };
    readonly width: {
      readonly DEFAULT: string;
      readonly thin: string;
      readonly thick: string;
    };
  };
  readonly effects: {
    readonly opacity: {
      readonly DEFAULT: string;
      readonly disabled: string;
    };
    readonly shadow: {
      readonly DEFAULT: string;
      readonly sm: string;
      readonly focus: string;
    };
  };
  readonly animation: {
    readonly duration: {
      readonly DEFAULT: string;
      readonly fast: string;
    };
    readonly easing: string;
  };
}
export declare const theme: ThemeTree;
export declare const vars: VarsTree;

declare module "styled-components" {
  /** `ThemeProvider` is optional; only app code that reads `theme` needs it (ADR 0010 decision 3). */
  export interface DefaultTheme extends Omit<ThemeTree, "scopes"> {}
}
