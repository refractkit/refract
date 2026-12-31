
/** A variable per token, by the theme's own path: it follows modes, scopes and `retheme`. Use these first. A token that is also a group has its own value under `base`. */
export declare const vars: {
  readonly colors: {
    readonly neutral: {
      readonly base: "var(--df-color-neutral)";
      readonly "50": "var(--df-color-neutral-50)";
      readonly "100": "var(--df-color-neutral-100)";
      readonly "200": "var(--df-color-neutral-200)";
      readonly "300": "var(--df-color-neutral-300)";
      readonly "400": "var(--df-color-neutral-400)";
      readonly "500": "var(--df-color-neutral-500)";
      readonly "600": "var(--df-color-neutral-600)";
      readonly "700": "var(--df-color-neutral-700)";
      readonly "750": "var(--df-color-neutral-750)";
      readonly "800": "var(--df-color-neutral-800)";
      readonly "900": "var(--df-color-neutral-900)";
      readonly "ink-6": "var(--df-color-neutral-ink-6)";
      readonly "ink-10": "var(--df-color-neutral-ink-10)";
    };
    readonly violet: {
      readonly base: "var(--df-color-violet)";
      readonly "50": "var(--df-color-violet-50)";
      readonly "100": "var(--df-color-violet-100)";
      readonly "200": "var(--df-color-violet-200)";
      readonly "300": "var(--df-color-violet-300)";
      readonly "400": "var(--df-color-violet-400)";
      readonly "500": "var(--df-color-violet-500)";
      readonly "600": "var(--df-color-violet-600)";
      readonly "700": "var(--df-color-violet-700)";
      readonly "750": "var(--df-color-violet-750)";
      readonly "800": "var(--df-color-violet-800)";
      readonly "900": "var(--df-color-violet-900)";
    };
    readonly blue: {
      readonly base: "var(--df-color-blue)";
      readonly "50": "var(--df-color-blue-50)";
      readonly "100": "var(--df-color-blue-100)";
      readonly "200": "var(--df-color-blue-200)";
      readonly "300": "var(--df-color-blue-300)";
      readonly "400": "var(--df-color-blue-400)";
      readonly "500": "var(--df-color-blue-500)";
      readonly "600": "var(--df-color-blue-600)";
      readonly "700": "var(--df-color-blue-700)";
      readonly "800": "var(--df-color-blue-800)";
      readonly "900": "var(--df-color-blue-900)";
      readonly "950": "var(--df-color-blue-950)";
    };
    readonly red: {
      readonly base: "var(--df-color-red)";
      readonly "50": "var(--df-color-red-50)";
      readonly "100": "var(--df-color-red-100)";
      readonly "200": "var(--df-color-red-200)";
      readonly "300": "var(--df-color-red-300)";
      readonly "400": "var(--df-color-red-400)";
      readonly "500": "var(--df-color-red-500)";
      readonly "600": "var(--df-color-red-600)";
      readonly "700": "var(--df-color-red-700)";
      readonly "800": "var(--df-color-red-800)";
      readonly "900": "var(--df-color-red-900)";
      readonly "950": "var(--df-color-red-950)";
    };
    readonly white: "var(--df-color-white)";
    readonly accent: {
      readonly base: "var(--df-color-accent)";
      readonly hover: "var(--df-color-accent-hover)";
      readonly pressed: "var(--df-color-accent-pressed)";
      readonly subtle: "var(--df-color-accent-subtle)";
      readonly "subtle-hover": "var(--df-color-accent-subtle-hover)";
      readonly "subtle-pressed": "var(--df-color-accent-subtle-pressed)";
      readonly text: "var(--df-color-accent-text)";
      readonly on: "var(--df-color-accent-on)";
    };
    readonly danger: {
      readonly base: "var(--df-color-danger)";
      readonly hover: "var(--df-color-danger-hover)";
      readonly pressed: "var(--df-color-danger-pressed)";
      readonly subtle: "var(--df-color-danger-subtle)";
      readonly "subtle-hover": "var(--df-color-danger-subtle-hover)";
      readonly "subtle-pressed": "var(--df-color-danger-subtle-pressed)";
      readonly text: "var(--df-color-danger-text)";
      readonly on: "var(--df-color-danger-on)";
    };
    readonly surface: {
      readonly base: "var(--df-color-surface)";
      readonly raised: "var(--df-color-surface-raised)";
      readonly inverse: "var(--df-color-surface-inverse)";
      readonly "inverse-hover": "var(--df-color-surface-inverse-hover)";
      readonly "inverse-pressed": "var(--df-color-surface-inverse-pressed)";
    };
    readonly text: {
      readonly base: "var(--df-color-text)";
      readonly secondary: "var(--df-color-text-secondary)";
    };
    readonly border: "var(--df-color-border)";
    readonly focus: "var(--df-color-focus)";
    readonly tone: {
      readonly base: "var(--df-color-tone)";
      readonly "fill-hover": "var(--df-color-tone-fill-hover)";
      readonly "fill-pressed": "var(--df-color-tone-fill-pressed)";
      readonly "on-fill": "var(--df-color-tone-on-fill)";
      readonly tint: "var(--df-color-tone-tint)";
      readonly "tint-hover": "var(--df-color-tone-tint-hover)";
      readonly "tint-pressed": "var(--df-color-tone-tint-pressed)";
      readonly text: "var(--df-color-tone-text)";
      readonly line: "var(--df-color-tone-line)";
    };
  };
  readonly typography: {
    readonly fontFamily: {
      readonly base: "var(--df-font)";
      readonly mono: "var(--df-font-mono)";
    };
    readonly fontWeight: {
      readonly base: "var(--df-font-weight)";
      readonly medium: "var(--df-font-weight-medium)";
      readonly semibold: "var(--df-font-weight-semibold)";
    };
    readonly lineHeight: {
      readonly base: "var(--df-leading)";
      readonly snug: "var(--df-leading-snug)";
    };
    readonly fontSize: {
      readonly base: "var(--df-text)";
      readonly xs: "var(--df-text-xs)";
      readonly sm: "var(--df-text-sm)";
      readonly md: "var(--df-text-md)";
      readonly lg: "var(--df-text-lg)";
      readonly xl: "var(--df-text-xl)";
      readonly "2xl": "var(--df-text-2xl)";
      readonly control: "var(--df-text-control)";
    };
  };
  readonly layout: {
    readonly spacing: {
      readonly base: "var(--df-spacing)";
      readonly "2xs": "var(--df-spacing-2xs)";
      readonly xs: "var(--df-spacing-xs)";
      readonly sm: "var(--df-spacing-sm)";
      readonly md: "var(--df-spacing-md)";
      readonly lg: "var(--df-spacing-lg)";
      readonly xl: "var(--df-spacing-xl)";
      readonly "2xl": "var(--df-spacing-2xl)";
      readonly "control-x": "var(--df-spacing-control-x)";
      readonly "control-y": "var(--df-spacing-control-y)";
      readonly "control-gap": "var(--df-spacing-control-gap)";
    };
    readonly sizes: {
      readonly base: "var(--df-sizes)";
      readonly "control-sm": "var(--df-sizes-control-sm)";
      readonly "control-md": "var(--df-sizes-control-md)";
      readonly "control-lg": "var(--df-sizes-control-lg)";
      readonly control: "var(--df-sizes-control)";
    };
  };
  readonly borders: {
    readonly radius: {
      readonly base: "var(--df-radius)";
      readonly sm: "var(--df-radius-sm)";
      readonly md: "var(--df-radius-md)";
      readonly lg: "var(--df-radius-lg)";
      readonly full: "var(--df-radius-full)";
      readonly control: "var(--df-radius-control)";
    };
    readonly width: {
      readonly base: "var(--df-border-width)";
      readonly thin: "var(--df-border-width-thin)";
      readonly thick: "var(--df-border-width-thick)";
    };
  };
  readonly effects: {
    readonly opacity: {
      readonly base: "var(--df-opacity)";
      readonly disabled: "var(--df-opacity-disabled)";
    };
    readonly shadow: {
      readonly base: "var(--df-shadow)";
      readonly sm: "var(--df-shadow-sm)";
      readonly focus: "var(--df-shadow-focus)";
    };
  };
  readonly animation: {
    readonly duration: {
      readonly base: "var(--df-duration)";
      readonly fast: "var(--df-duration-fast)";
    };
    readonly easing: "var(--df-ease)";
  };
};

/** The literal values at the default modes, with no breakpoint applied: they follow no mode, breakpoint, scope or `retheme`. `scopes` holds what each brand and island changes. A colour made live from a seed (a ladder) is the build's value, fitted to sRGB, so the page's can differ slightly. A value the build can't know is left out. */
export declare const theme: {
  readonly colors: {
    readonly neutral: {
      readonly base: "#66656b";
      readonly "50": "#f4f2f9";
      readonly "100": "#e3e2e8";
      readonly "200": "#c9c8ce";
      readonly "300": "#a9a8ae";
      readonly "400": "#807f86";
      readonly "500": "#636268";
      readonly "600": "#48474d";
      readonly "700": "#36343a";
      readonly "750": "#2a292f";
      readonly "800": "#1f1e24";
      readonly "900": "#0b0a0f";
      readonly "ink-6": "rgb(11 10 15 / 0.06)";
      readonly "ink-10": "rgb(11 10 15 / 0.1)";
    };
    readonly violet: {
      readonly base: "#814edf";
      readonly "50": "#f4f1ff";
      readonly "100": "#e4deff";
      readonly "200": "#cdbdff";
      readonly "300": "#b193ff";
      readonly "400": "#8d5bed";
      readonly "500": "#7139cb";
      readonly "600": "#560ea9";
      readonly "700": "#420085";
      readonly "750": "#34006d";
      readonly "800": "#270055";
      readonly "900": "#100029";
    };
    readonly blue: {
      readonly base: "#008cdd";
      readonly "50": "#f0f8ff";
      readonly "100": "#ddefff";
      readonly "200": "#b9deff";
      readonly "300": "#88c8ff";
      readonly "400": "#3aabfd";
      readonly "500": "#008cdd";
      readonly "600": "#0072b5";
      readonly "700": "#005c93";
      readonly "800": "#004672";
      readonly "900": "#003253";
      readonly "950": "#001f36";
    };
    readonly red: {
      readonly base: "#e03931";
      readonly "50": "#fff4f2";
      readonly "100": "#ffe5e1";
      readonly "200": "#ffc8c0";
      readonly "300": "#ffa195";
      readonly "400": "#ff6557";
      readonly "500": "#e03931";
      readonly "600": "#c31114";
      readonly "700": "#a10008";
      readonly "800": "#7f0005";
      readonly "900": "#5e0003";
      readonly "950": "#3f0001";
    };
    readonly white: "#ffffff";
    readonly accent: {
      readonly base: "#8d5bed";
      readonly hover: "#b193ff";
      readonly pressed: "#cdbdff";
      readonly subtle: "#e4deff";
      readonly "subtle-hover": "#cdbdff";
      readonly "subtle-pressed": "#b193ff";
      readonly text: "#420085";
      readonly on: "#0b0a0f";
    };
    readonly danger: {
      readonly base: "#ff6557";
      readonly hover: "#ffa195";
      readonly pressed: "#ffc8c0";
      readonly subtle: "#ffe5e1";
      readonly "subtle-hover": "#ffc8c0";
      readonly "subtle-pressed": "#ffa195";
      readonly text: "#a10008";
      readonly on: "#0b0a0f";
    };
    readonly surface: {
      readonly base: "#f4f2f9";
      readonly raised: "#ffffff";
      readonly inverse: "#1f1e24";
      readonly "inverse-hover": "#36343a";
      readonly "inverse-pressed": "#48474d";
    };
    readonly text: {
      readonly base: "#0b0a0f";
      readonly secondary: "#48474d";
    };
    readonly border: "#c9c8ce";
    readonly focus: "#8d5bed";
    readonly tone: {
      readonly base: "#8d5bed";
      readonly "fill-hover": "#b193ff";
      readonly "fill-pressed": "#cdbdff";
      readonly "on-fill": "#0b0a0f";
      readonly tint: "#e4deff";
      readonly "tint-hover": "#cdbdff";
      readonly "tint-pressed": "#b193ff";
      readonly text: "#420085";
      readonly line: "#8d5bed";
    };
  };
  readonly typography: {
    readonly fontFamily: {
      readonly base: "Inter, ui-sans-serif, system-ui, sans-serif";
      readonly mono: "'JetBrains Mono', ui-monospace, monospace";
    };
    readonly fontWeight: {
      readonly base: "400";
      readonly medium: "500";
      readonly semibold: "600";
    };
    readonly lineHeight: {
      readonly base: "1.5";
      readonly snug: "1.25";
    };
    readonly fontSize: {
      readonly base: "1rem";
      readonly xs: "0.625rem";
      readonly sm: "0.8125rem";
      readonly md: "1rem";
      readonly lg: "1.25rem";
      readonly xl: "1.5625rem";
      readonly "2xl": "1.9375rem";
      readonly control: "1rem";
    };
  };
  readonly layout: {
    readonly spacing: {
      readonly base: "4px";
      readonly "2xs": "4px";
      readonly xs: "8px";
      readonly sm: "12px";
      readonly md: "16px";
      readonly lg: "24px";
      readonly xl: "32px";
      readonly "2xl": "48px";
      readonly "control-x": "16px";
      readonly "control-y": "8px";
      readonly "control-gap": "8px";
    };
    readonly sizes: {
      readonly base: "20px";
      readonly "control-sm": "32px";
      readonly "control-md": "40px";
      readonly "control-lg": "48px";
      readonly control: "40px";
    };
  };
  readonly borders: {
    readonly radius: {
      readonly base: "8px";
      readonly sm: "4px";
      readonly md: "8px";
      readonly lg: "12px";
      readonly full: "9999px";
      readonly control: "8px";
    };
    readonly width: {
      readonly base: "1px";
      readonly thin: "1px";
      readonly thick: "2px";
    };
  };
  readonly effects: {
    readonly opacity: {
      readonly base: "1";
      readonly disabled: "0.45";
    };
    readonly shadow: {
      readonly base: "0 4px 8px -2px rgb(11 10 15 / 0.1)";
      readonly sm: "0 1px 2px rgb(11 10 15 / 0.06), 0 1px 3px rgb(11 10 15 / 0.1)";
      readonly focus: "0 0 0 3px #8d5bed";
    };
  };
  readonly animation: {
    readonly duration: {
      readonly base: "200ms";
      readonly fast: "100ms";
    };
    readonly easing: "cubic-bezier(0.2, 0, 0, 1)";
  };
  readonly scopes: {
    readonly blue: {
      readonly colors: {
        readonly accent: {
          readonly base: "#3aabfd";
          readonly hover: "#88c8ff";
          readonly pressed: "#b9deff";
          readonly subtle: "#ddefff";
          readonly "subtle-hover": "#b9deff";
          readonly "subtle-pressed": "#88c8ff";
          readonly text: "#005c93";
        };
        readonly focus: "#3aabfd";
        readonly tone: {
          readonly base: "#3aabfd";
          readonly "fill-hover": "#88c8ff";
          readonly "fill-pressed": "#b9deff";
          readonly tint: "#ddefff";
          readonly "tint-hover": "#b9deff";
          readonly "tint-pressed": "#88c8ff";
          readonly text: "#005c93";
          readonly line: "#3aabfd";
        };
      };
      readonly effects: {
        readonly shadow: {
          readonly focus: "0 0 0 3px #3aabfd";
        };
      };
    };
  };
};

export type Vars = typeof vars;
export type Theme = typeof theme;
/** For styled-components' `ThemeProvider`: `theme`, with `vars` beside it. */
export type ProviderTheme = Theme & { readonly vars: Vars };
/** For styled-components' `ThemeProvider`: `theme`, with `vars` beside it. */
export declare const providerTheme: ProviderTheme;
