"use client";
// styled-components output, components (ADR 0010 decision 3). The one module with a directive; styled/index.js re-exports it.
// One component per part, PascalCase, /*#__PURE__*/ so a bundler drops the unused ones. Styles are static: tokens appear
// only as var(--…), no interpolation reads a prop, so a class never depends on props. The anchor class is the componentId.
import * as sc from "styled-components";
import { createElement } from "react";
import { modes, scope } from "../index.js";
import { LAYERS } from "./_layers.js";

// the namespace import with the default interop (question 105): plain Node ESM hands over module.exports as the default
const styled = sc.default?.default ?? sc.default;
const { createGlobalStyle, css } = sc.createGlobalStyle ? sc : sc.default;

// the part's styles as `css` fragments, for an app's own component: `styled.a\`${buttonStyles.root}\``. Each starts with the statement.
export const buttonStyles = {
  root: css`
  ${LAYERS}
  @layer refract.base.parts {
    font-family: var(--df-typography-fontFamily);
    font-size: var(--df-typography-fontSize-control);
    font-weight: var(--df-typography-fontWeight-medium);
    line-height: var(--df-typography-lineHeight-snug);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--df-layout-spacing-control-gap);
    height: var(--df-layout-sizes-control);
    box-sizing: border-box;
    position: relative;
    padding-inline: var(--df-layout-spacing-control-x);
    border-radius: var(--df-borders-radius-control);
    border-width: var(--df-borders-width-thin);
    border-style: solid;
    border-color: transparent;
    background: var(--df-colors-tone);
    color: var(--df-colors-tone-on-fill);
    cursor: pointer;
    user-select: none;
    white-space: nowrap;
    text-decoration: none;
    transition-property: background-color, color, box-shadow;
    transition-duration: var(--df-animation-duration-fast);
    transition-timing-function: var(--df-animation-easing);

    &:where([data-df-button-kind="soft"]) {
      background: var(--df-colors-tone-tint);
      color: var(--df-colors-tone-text);
    }

    &:where([data-df-button-kind="outline"]) {
      background: transparent;
      border-color: var(--df-colors-tone-line);
      color: var(--df-colors-tone-text);
    }

    &:where([data-df-button-position="first"]) {
      border-start-end-radius: 0;
      border-end-end-radius: 0;
    }

    &:where([data-df-button-position="middle"]) {
      border-radius: 0;
      margin-inline-start: calc(-1 * var(--df-borders-width-thin));
    }

    &:where([data-df-button-position="last"]) {
      border-start-start-radius: 0;
      border-end-start-radius: 0;
      margin-inline-start: calc(-1 * var(--df-borders-width-thin));
    }
  }

  @layer refract.interactive.parts {
    &:where(:hover) {
      background: var(--df-colors-tone-fill-hover);
    }

    &:where([data-df-button-kind="soft"]:hover) {
      background: var(--df-colors-tone-tint-hover);
    }

    &:where([data-df-button-kind="outline"]:hover) {
      background: var(--df-colors-tone-tint);
    }

    &:where(:focus-visible) {
      outline: none;
      box-shadow: var(--df-effects-shadow-focus);
      z-index: 1;
    }

    &:where(:active) {
      background: var(--df-colors-tone-fill-pressed);
    }

    &:where([data-df-button-kind="soft"]:active) {
      background: var(--df-colors-tone-tint-pressed);
    }

    &:where([data-df-button-kind="outline"]:active) {
      background: var(--df-colors-tone-tint-hover);
    }
  }

  @layer refract.selected.parts {
    &:where([aria-pressed="true"]) {
      background: var(--df-colors-tone-fill-pressed);
    }

    &:where([data-df-button-kind="soft"][aria-pressed="true"]) {
      background: var(--df-colors-tone);
      color: var(--df-colors-tone-on-fill);
    }

    &:where([data-df-button-kind="outline"][aria-pressed="true"]) {
      background: var(--df-colors-tone-tint-pressed);
      color: var(--df-colors-tone-text);
    }
  }

  @layer refract.invalid-disabled.parts {
    &:where(:disabled, [disabled], [aria-disabled="true"]) {
      opacity: var(--df-effects-opacity-disabled);
      cursor: not-allowed;
      background: var(--df-colors-tone);
      color: var(--df-colors-tone-on-fill);
    }

    &:where([data-df-button-kind="soft"]:is(:disabled, [disabled], [aria-disabled="true"])) {
      background: var(--df-colors-tone-tint);
      color: var(--df-colors-tone-text);
    }

    &:where([data-df-button-kind="outline"]:is(:disabled, [disabled], [aria-disabled="true"])) {
      background: transparent;
      color: var(--df-colors-tone-text);
    }
  }

  @layer refract.env.parts {
    @media (prefers-reduced-motion: reduce) {
      & {
        transition-duration: 0ms;
      }
    }

    @media (forced-colors: active) {
      &:where(:focus-visible) {
        outline: 3px solid transparent;
        outline-offset: 0;
      }
    }
  }
`,
  icon: css`
  ${LAYERS}
  @layer refract.base.parts {
    display: inline-flex;
    flex-shrink: 0;
    width: 1em;
    height: 1em;
    transition-property: transform;
    transition-duration: var(--df-animation-duration-fast);
    transition-timing-function: var(--df-animation-easing);
  }

  @layer refract.interactive.parts {
    /* the one within read, written relative to & (the part), the anchor kept on the button */
    :where(.df-button:hover:not(:disabled, [disabled], [aria-disabled="true"])) > &,
    :where(.df-button:hover:not(:disabled, [disabled], [aria-disabled="true"])) > :where(:not(.df-button)) > &,
    :where(.df-button:hover:not(:disabled, [disabled], [aria-disabled="true"])) &:where(:not(.df-button > &)):where(:not(.df-button > :where(:not(.df-button)) > &)) {
      transform: translateX(2px);
    }
  }

  @layer refract.env.parts {
    @media (prefers-reduced-motion: reduce) {
      & {
        transition-duration: 0ms;
      }
    }
  }
`,
};

// a prop value that is the axis default prints nothing, as the CSS helper does (button.root())
const written = (value, fallback) => (value === undefined || value === fallback ? undefined : value);

export const Button = /*#__PURE__*/ styled.button
  .withConfig({ componentId: "df-button", shouldForwardProp: (prop) => !["kind", "position", "instance", "overrides"].includes(prop) })
  .attrs((props) => ({
    "data-df-button-kind": written(props.kind, "solid"),
    "data-df-button-position": written(props.position, "none"),
    className: props.instance,
  }))`${buttonStyles.root}`;

export const ButtonIcon = /*#__PURE__*/ styled.span
  .withConfig({ componentId: "df-button-icon", shouldForwardProp: (prop) => prop !== "overrides" })`${buttonStyles.icon}`;

// tokens with their toggles and mode rules, the reset, the globals (ADR 0010 decision 3). This theme has no structure,
// keyframes, utility or instance part, so none prints.
export const GlobalStyle = /*#__PURE__*/ createGlobalStyle`
  ${LAYERS}
  @layer refract.tokens {
    :root {
      --df-colors-neutral: oklch(0.51 0.01 295);
      --df-colors-neutral-50: oklch(0.965 0.009 295);
      --df-colors-neutral-100: oklch(0.915 0.009 295);
      --df-colors-neutral-200: oklch(0.835 0.009 295);
      --df-colors-neutral-300: oklch(0.735 0.009 295);
      --df-colors-neutral-400: oklch(0.6 0.01 295);
      --df-colors-neutral-500: oklch(0.5 0.01 295);
      --df-colors-neutral-600: oklch(0.4 0.01 295);
      --df-colors-neutral-700: oklch(0.33 0.01 295);
      --df-colors-neutral-750: oklch(0.285 0.01 295);
      --df-colors-neutral-800: oklch(0.24 0.01 295);
      --df-colors-neutral-900: oklch(0.15 0.01 295);
      --df-colors-neutral-ink-6: oklch(0.15 0.01 295 / 0.06);
      --df-colors-neutral-ink-10: oklch(0.15 0.01 295 / 0.1);
      --df-colors-violet: oklch(0.56 0.21 295);
      --df-colors-violet-50: oklch(0.965 0.0184 295);
      --df-colors-violet-100: oklch(0.915 0.0457 295);
      --df-colors-violet-200: oklch(0.835 0.0918 295);
      --df-colors-violet-300: oklch(0.735 0.1538 295);
      --df-colors-violet-400: oklch(0.6 0.21 295);
      --df-colors-violet-500: oklch(0.5 0.21 295);
      --df-colors-violet-600: oklch(0.4 0.21 295);
      --df-colors-violet-700: oklch(0.33 0.1812 295);
      --df-colors-violet-750: oklch(0.285 0.1565 295);
      --df-colors-violet-800: oklch(0.24 0.1318 295);
      --df-colors-violet-900: oklch(0.15 0.0824 295);
      --df-colors-blue: oklch(0.62 0.1561 245);
      --df-colors-blue-50: oklch(0.95 0.0256 245);
      --df-colors-blue-100: oklch(0.9 0.0521 245);
      --df-colors-blue-200: oklch(0.8 0.1083 245);
      --df-colors-blue-300: oklch(0.7 0.1561 245);
      --df-colors-blue-400: oklch(0.6 0.151 245);
      --df-colors-blue-500: oklch(0.5 0.1259 245);
      --df-colors-blue-600: oklch(0.4 0.1007 245);
      --df-colors-blue-700: oklch(0.3 0.0755 245);
      --df-colors-blue-800: oklch(0.2 0.0503 245);
      --df-colors-blue-900: oklch(0.1 0.0252 245);
      --df-colors-blue-950: oklch(0.05 0.0127 245);
      --df-colors-red: oklch(0.6 0.205 28);
      --df-colors-red-50: oklch(0.95 0.0249 28);
      --df-colors-red-100: oklch(0.9 0.0521 28);
      --df-colors-red-200: oklch(0.8 0.1146 28);
      --df-colors-red-300: oklch(0.7 0.1911 28);
      --df-colors-red-400: oklch(0.6 0.205 28);
      --df-colors-red-500: oklch(0.5 0.2044 28);
      --df-colors-red-600: oklch(0.4 0.1635 28);
      --df-colors-red-700: oklch(0.3 0.1226 28);
      --df-colors-red-800: oklch(0.2 0.0818 28);
      --df-colors-red-900: oklch(0.1 0.0409 28);
      --df-colors-red-950: oklch(0.05 0.0206 28);
      --df-colors-white: oklch(1 0 0);
      --df-colors-accent: var(--df-colors-violet-400);
      --df-colors-accent-hover: var(--df-colors-violet-300);
      --df-colors-accent-pressed: var(--df-colors-violet-200);
      --df-colors-accent-subtle: var(--df-colors-violet-100);
      --df-colors-accent-subtle-hover: var(--df-colors-violet-200);
      --df-colors-accent-subtle-pressed: var(--df-colors-violet-300);
      --df-colors-accent-text: var(--df-colors-violet-700);
      --df-colors-accent-on: oklch(0.15 0.01 295);
      --df-colors-danger: var(--df-colors-red-400);
      --df-colors-danger-hover: var(--df-colors-red-300);
      --df-colors-danger-pressed: var(--df-colors-red-200);
      --df-colors-danger-subtle: var(--df-colors-red-100);
      --df-colors-danger-subtle-hover: var(--df-colors-red-200);
      --df-colors-danger-subtle-pressed: var(--df-colors-red-300);
      --df-colors-danger-text: var(--df-colors-red-700);
      --df-colors-danger-on: oklch(0.15 0.01 295);
      --df-colors-surface: var(--df-colors-neutral-50);
      --df-colors-surface-raised: var(--df-colors-white);
      --df-colors-surface-inverse: var(--df-colors-neutral-800);
      --df-colors-surface-inverse-hover: var(--df-colors-neutral-700);
      --df-colors-surface-inverse-pressed: var(--df-colors-neutral-600);
      --df-colors-text: var(--df-colors-neutral-900);
      --df-colors-text-secondary: var(--df-colors-neutral-600);
      --df-colors-border: var(--df-colors-neutral-200);
      --df-colors-focus: var(--df-colors-accent);
      --df-colors-tone: var(--df-colors-accent);
      --df-colors-tone-fill-hover: var(--df-colors-accent-hover);
      --df-colors-tone-fill-pressed: var(--df-colors-accent-pressed);
      --df-colors-tone-on-fill: var(--df-colors-accent-on);
      --df-colors-tone-tint: var(--df-colors-accent-subtle);
      --df-colors-tone-tint-hover: var(--df-colors-accent-subtle-hover);
      --df-colors-tone-tint-pressed: var(--df-colors-accent-subtle-pressed);
      --df-colors-tone-text: var(--df-colors-accent-text);
      --df-colors-tone-line: var(--df-colors-accent);
      --df-typography-fontFamily: Inter, ui-sans-serif, system-ui, sans-serif;
      --df-typography-fontFamily-mono: 'JetBrains Mono', ui-monospace, monospace;
      --df-typography-fontWeight: 400;
      --df-typography-fontWeight-medium: 500;
      --df-typography-fontWeight-semibold: 600;
      --df-typography-lineHeight: 1.5;
      --df-typography-lineHeight-snug: 1.25;
      --df-typography-fontSize: 1rem;
      --df-typography-fontSize-px: 16;
      --df-typography-fontSize-ratio: 1.25;
      --df-typography-fontSize-xs: calc(round(var(--df-typography-fontSize-px) * pow(var(--df-typography-fontSize-ratio), -2), 1) / 16 * 1rem);
      --df-typography-fontSize-sm: calc(round(var(--df-typography-fontSize-px) * pow(var(--df-typography-fontSize-ratio), -1), 1) / 16 * 1rem);
      --df-typography-fontSize-md: calc(round(var(--df-typography-fontSize-px), 1) / 16 * 1rem);
      --df-typography-fontSize-lg: calc(round(var(--df-typography-fontSize-px) * pow(var(--df-typography-fontSize-ratio), 1), 1) / 16 * 1rem);
      --df-typography-fontSize-xl: calc(round(var(--df-typography-fontSize-px) * pow(var(--df-typography-fontSize-ratio), 2), 1) / 16 * 1rem);
      --df-typography-fontSize-2xl: calc(round(var(--df-typography-fontSize-px) * pow(var(--df-typography-fontSize-ratio), 3), 1) / 16 * 1rem);
      --df-typography-fontSize-control: var(--df-typography-fontSize-md);
      --df-layout-spacing: 4px;
      --df-layout-spacing-2xs: calc(var(--df-layout-spacing) * 1);
      --df-layout-spacing-xs: calc(var(--df-layout-spacing) * 2);
      --df-layout-spacing-sm: calc(var(--df-layout-spacing) * 3);
      --df-layout-spacing-md: calc(var(--df-layout-spacing) * 4);
      --df-layout-spacing-lg: calc(var(--df-layout-spacing) * 6);
      --df-layout-spacing-xl: calc(var(--df-layout-spacing) * 8);
      --df-layout-spacing-2xl: calc(var(--df-layout-spacing) * 12);
      --df-layout-spacing-control-x: var(--df-layout-spacing-md);
      --df-layout-spacing-control-y: var(--df-layout-spacing-xs);
      --df-layout-spacing-control-gap: var(--df-layout-spacing-xs);
      --df-layout-sizes: 20px;
      --df-layout-sizes-control-sm: 32px;
      --df-layout-sizes-control-md: 40px;
      --df-layout-sizes-control-lg: 48px;
      --df-layout-sizes-control: var(--df-layout-sizes-control-md);
      --df-borders-radius: 8px;
      --df-borders-radius-sm: 4px;
      --df-borders-radius-md: 8px;
      --df-borders-radius-lg: 12px;
      --df-borders-radius-full: 9999px;
      --df-borders-radius-control: var(--df-borders-radius-md);
      --df-borders-width: 1px;
      --df-borders-width-thin: 1px;
      --df-borders-width-thick: 2px;
      --df-effects-opacity: 1;
      --df-effects-opacity-disabled: 0.45;
      --df-effects-shadow: 0 4px 8px -2px var(--df-colors-neutral-ink-10);
      --df-effects-shadow-sm: 0 1px 2px 0 var(--df-colors-neutral-ink-6), 0 1px 3px 0 var(--df-colors-neutral-ink-10);
      --df-effects-shadow-focus: 0 0 0 3px var(--df-colors-focus);
      --df-animation-duration: 200ms;
      --df-animation-duration-fast: 100ms;
      --df-animation-easing: cubic-bezier(0.2, 0, 0, 1);
      --df-theme-light: initial;
      --df-theme-dark: var(--_,);
      --df-tone-accent: initial;
      --df-tone-neutral: var(--_,);
      --df-tone-danger: var(--_,);
      --df-size-sm: var(--_,);
      --df-size-md: initial;
      --df-size-lg: var(--_,);
      color-scheme: light;
    }

    @media (prefers-color-scheme: dark) {
      :root:not(:where([data-df-theme])) {
        --df-colors-accent-subtle: var(--df-colors-violet-700);
        --df-colors-accent-subtle-hover: var(--df-colors-violet-600);
        --df-colors-accent-subtle-pressed: var(--df-colors-violet-500);
        --df-colors-accent-text: var(--df-colors-violet-200);
        --df-colors-danger-subtle: var(--df-colors-red-700);
        --df-colors-danger-subtle-hover: var(--df-colors-red-600);
        --df-colors-danger-subtle-pressed: var(--df-colors-red-500);
        --df-colors-danger-text: var(--df-colors-red-200);
        --df-colors-surface: var(--df-colors-neutral-900);
        --df-colors-surface-raised: var(--df-colors-neutral-800);
        --df-colors-surface-inverse: var(--df-colors-neutral-50);
        --df-colors-surface-inverse-hover: var(--df-colors-neutral-100);
        --df-colors-surface-inverse-pressed: var(--df-colors-neutral-200);
        --df-colors-text: var(--df-colors-neutral-50);
        --df-colors-text-secondary: var(--df-colors-neutral-200);
        --df-colors-border: var(--df-colors-neutral-700);
        --df-colors-focus: var(--df-colors-accent-hover);
        --df-colors-tone: var(--df-tone-accent, var(--df-colors-accent)) var(--df-tone-neutral, var(--df-colors-surface-inverse)) var(--df-tone-danger, var(--df-colors-danger));
        --df-colors-tone-fill-hover: var(--df-tone-accent, var(--df-colors-accent-hover)) var(--df-tone-neutral, var(--df-colors-surface-inverse-hover)) var(--df-tone-danger, var(--df-colors-danger-hover));
        --df-colors-tone-fill-pressed: var(--df-tone-accent, var(--df-colors-accent-pressed)) var(--df-tone-neutral, var(--df-colors-surface-inverse-pressed)) var(--df-tone-danger, var(--df-colors-danger-pressed));
        --df-colors-tone-on-fill: var(--df-tone-accent, var(--df-colors-accent-on)) var(--df-tone-neutral, var(--df-colors-surface)) var(--df-tone-danger, var(--df-colors-danger-on));
        --df-colors-tone-tint: var(--df-tone-accent, var(--df-colors-accent-subtle)) var(--df-tone-neutral, var(--df-colors-surface-raised)) var(--df-tone-danger, var(--df-colors-danger-subtle));
        --df-colors-tone-tint-hover: var(--df-tone-accent, var(--df-colors-accent-subtle-hover)) var(--df-tone-neutral, var(--df-colors-neutral-100)) var(--df-tone-danger, var(--df-colors-danger-subtle-hover));
        --df-colors-tone-tint-pressed: var(--df-tone-accent, var(--df-colors-accent-subtle-pressed)) var(--df-tone-neutral, var(--df-colors-neutral-200)) var(--df-tone-danger, var(--df-colors-danger-subtle-pressed));
        --df-colors-tone-text: var(--df-tone-accent, var(--df-colors-accent-text)) var(--df-tone-neutral, var(--df-colors-text)) var(--df-tone-danger, var(--df-colors-danger-text));
        --df-colors-tone-line: var(--df-tone-accent, var(--df-colors-accent)) var(--df-tone-neutral, var(--df-colors-border)) var(--df-tone-danger, var(--df-colors-danger));
        --df-effects-shadow-focus: 0 0 0 3px var(--df-colors-focus);
        --df-theme-light: var(--_,);
        --df-theme-dark: initial;
        color-scheme: dark;
      }
    }

    [data-df-theme="light"] {
      --df-colors-accent-subtle: var(--df-colors-violet-100);
      --df-colors-accent-subtle-hover: var(--df-colors-violet-200);
      --df-colors-accent-subtle-pressed: var(--df-colors-violet-300);
      --df-colors-accent-text: var(--df-colors-violet-700);
      --df-colors-danger-subtle: var(--df-colors-red-100);
      --df-colors-danger-subtle-hover: var(--df-colors-red-200);
      --df-colors-danger-subtle-pressed: var(--df-colors-red-300);
      --df-colors-danger-text: var(--df-colors-red-700);
      --df-colors-surface: var(--df-colors-neutral-50);
      --df-colors-surface-raised: var(--df-colors-white);
      --df-colors-surface-inverse: var(--df-colors-neutral-800);
      --df-colors-surface-inverse-hover: var(--df-colors-neutral-700);
      --df-colors-surface-inverse-pressed: var(--df-colors-neutral-600);
      --df-colors-text: var(--df-colors-neutral-900);
      --df-colors-text-secondary: var(--df-colors-neutral-600);
      --df-colors-border: var(--df-colors-neutral-200);
      --df-colors-focus: var(--df-colors-accent);
      --df-colors-tone: var(--df-tone-accent, var(--df-colors-accent)) var(--df-tone-neutral, var(--df-colors-surface-inverse)) var(--df-tone-danger, var(--df-colors-danger));
      --df-colors-tone-fill-hover: var(--df-tone-accent, var(--df-colors-accent-hover)) var(--df-tone-neutral, var(--df-colors-surface-inverse-hover)) var(--df-tone-danger, var(--df-colors-danger-hover));
      --df-colors-tone-fill-pressed: var(--df-tone-accent, var(--df-colors-accent-pressed)) var(--df-tone-neutral, var(--df-colors-surface-inverse-pressed)) var(--df-tone-danger, var(--df-colors-danger-pressed));
      --df-colors-tone-on-fill: var(--df-tone-accent, var(--df-colors-accent-on)) var(--df-tone-neutral, var(--df-colors-surface)) var(--df-tone-danger, var(--df-colors-danger-on));
      --df-colors-tone-tint: var(--df-tone-accent, var(--df-colors-accent-subtle)) var(--df-tone-neutral, var(--df-colors-surface-raised)) var(--df-tone-danger, var(--df-colors-danger-subtle));
      --df-colors-tone-tint-hover: var(--df-tone-accent, var(--df-colors-accent-subtle-hover)) var(--df-tone-neutral, var(--df-colors-neutral-100)) var(--df-tone-danger, var(--df-colors-danger-subtle-hover));
      --df-colors-tone-tint-pressed: var(--df-tone-accent, var(--df-colors-accent-subtle-pressed)) var(--df-tone-neutral, var(--df-colors-neutral-200)) var(--df-tone-danger, var(--df-colors-danger-subtle-pressed));
      --df-colors-tone-text: var(--df-tone-accent, var(--df-colors-accent-text)) var(--df-tone-neutral, var(--df-colors-text)) var(--df-tone-danger, var(--df-colors-danger-text));
      --df-colors-tone-line: var(--df-tone-accent, var(--df-colors-accent)) var(--df-tone-neutral, var(--df-colors-border)) var(--df-tone-danger, var(--df-colors-danger));
      --df-effects-shadow-focus: 0 0 0 3px var(--df-colors-focus);
      --df-theme-light: initial;
      --df-theme-dark: var(--_,);
      color-scheme: light;
    }

    [data-df-theme="dark"] {
      --df-colors-accent-subtle: var(--df-colors-violet-700);
      --df-colors-accent-subtle-hover: var(--df-colors-violet-600);
      --df-colors-accent-subtle-pressed: var(--df-colors-violet-500);
      --df-colors-accent-text: var(--df-colors-violet-200);
      --df-colors-danger-subtle: var(--df-colors-red-700);
      --df-colors-danger-subtle-hover: var(--df-colors-red-600);
      --df-colors-danger-subtle-pressed: var(--df-colors-red-500);
      --df-colors-danger-text: var(--df-colors-red-200);
      --df-colors-surface: var(--df-colors-neutral-900);
      --df-colors-surface-raised: var(--df-colors-neutral-800);
      --df-colors-surface-inverse: var(--df-colors-neutral-50);
      --df-colors-surface-inverse-hover: var(--df-colors-neutral-100);
      --df-colors-surface-inverse-pressed: var(--df-colors-neutral-200);
      --df-colors-text: var(--df-colors-neutral-50);
      --df-colors-text-secondary: var(--df-colors-neutral-200);
      --df-colors-border: var(--df-colors-neutral-700);
      --df-colors-focus: var(--df-colors-accent-hover);
      --df-colors-tone: var(--df-tone-accent, var(--df-colors-accent)) var(--df-tone-neutral, var(--df-colors-surface-inverse)) var(--df-tone-danger, var(--df-colors-danger));
      --df-colors-tone-fill-hover: var(--df-tone-accent, var(--df-colors-accent-hover)) var(--df-tone-neutral, var(--df-colors-surface-inverse-hover)) var(--df-tone-danger, var(--df-colors-danger-hover));
      --df-colors-tone-fill-pressed: var(--df-tone-accent, var(--df-colors-accent-pressed)) var(--df-tone-neutral, var(--df-colors-surface-inverse-pressed)) var(--df-tone-danger, var(--df-colors-danger-pressed));
      --df-colors-tone-on-fill: var(--df-tone-accent, var(--df-colors-accent-on)) var(--df-tone-neutral, var(--df-colors-surface)) var(--df-tone-danger, var(--df-colors-danger-on));
      --df-colors-tone-tint: var(--df-tone-accent, var(--df-colors-accent-subtle)) var(--df-tone-neutral, var(--df-colors-surface-raised)) var(--df-tone-danger, var(--df-colors-danger-subtle));
      --df-colors-tone-tint-hover: var(--df-tone-accent, var(--df-colors-accent-subtle-hover)) var(--df-tone-neutral, var(--df-colors-neutral-100)) var(--df-tone-danger, var(--df-colors-danger-subtle-hover));
      --df-colors-tone-tint-pressed: var(--df-tone-accent, var(--df-colors-accent-subtle-pressed)) var(--df-tone-neutral, var(--df-colors-neutral-200)) var(--df-tone-danger, var(--df-colors-danger-subtle-pressed));
      --df-colors-tone-text: var(--df-tone-accent, var(--df-colors-accent-text)) var(--df-tone-neutral, var(--df-colors-text)) var(--df-tone-danger, var(--df-colors-danger-text));
      --df-colors-tone-line: var(--df-tone-accent, var(--df-colors-accent)) var(--df-tone-neutral, var(--df-colors-border)) var(--df-tone-danger, var(--df-colors-danger));
      --df-effects-shadow-focus: 0 0 0 3px var(--df-colors-focus);
      --df-theme-light: var(--_,);
      --df-theme-dark: initial;
      color-scheme: dark;
    }

    [data-df-tone="accent"] {
      --df-colors-tone: var(--df-colors-accent);
      --df-colors-tone-fill-hover: var(--df-colors-accent-hover);
      --df-colors-tone-fill-pressed: var(--df-colors-accent-pressed);
      --df-colors-tone-on-fill: var(--df-colors-accent-on);
      --df-colors-tone-tint: var(--df-colors-accent-subtle);
      --df-colors-tone-tint-hover: var(--df-colors-accent-subtle-hover);
      --df-colors-tone-tint-pressed: var(--df-colors-accent-subtle-pressed);
      --df-colors-tone-text: var(--df-colors-accent-text);
      --df-colors-tone-line: var(--df-colors-accent);
      --df-tone-accent: initial;
      --df-tone-neutral: var(--_,);
      --df-tone-danger: var(--_,);
    }

    [data-df-tone="neutral"] {
      --df-colors-tone: var(--df-colors-surface-inverse);
      --df-colors-tone-fill-hover: var(--df-colors-surface-inverse-hover);
      --df-colors-tone-fill-pressed: var(--df-colors-surface-inverse-pressed);
      --df-colors-tone-on-fill: var(--df-colors-surface);
      --df-colors-tone-tint: var(--df-colors-surface-raised);
      --df-colors-tone-tint-hover: var(--df-colors-neutral-100);
      --df-colors-tone-tint-pressed: var(--df-colors-neutral-200);
      --df-colors-tone-text: var(--df-colors-text);
      --df-colors-tone-line: var(--df-colors-border);
      --df-tone-accent: var(--_,);
      --df-tone-neutral: initial;
      --df-tone-danger: var(--_,);
    }

    [data-df-tone="danger"] {
      --df-colors-tone: var(--df-colors-danger);
      --df-colors-tone-fill-hover: var(--df-colors-danger-hover);
      --df-colors-tone-fill-pressed: var(--df-colors-danger-pressed);
      --df-colors-tone-on-fill: var(--df-colors-danger-on);
      --df-colors-tone-tint: var(--df-colors-danger-subtle);
      --df-colors-tone-tint-hover: var(--df-colors-danger-subtle-hover);
      --df-colors-tone-tint-pressed: var(--df-colors-danger-subtle-pressed);
      --df-colors-tone-text: var(--df-colors-danger-text);
      --df-colors-tone-line: var(--df-colors-danger);
      --df-tone-accent: var(--_,);
      --df-tone-neutral: var(--_,);
      --df-tone-danger: initial;
    }

    [data-df-size="md"] {
      --df-typography-fontSize-control: var(--df-typography-fontSize-md);
      --df-layout-spacing-control-x: var(--df-layout-spacing-md);
      --df-layout-spacing-control-y: var(--df-layout-spacing-xs);
      --df-layout-sizes-control: var(--df-layout-sizes-control-md);
      --df-borders-radius-control: var(--df-borders-radius-md);
      --df-size-sm: var(--_,);
      --df-size-md: initial;
      --df-size-lg: var(--_,);
    }

    [data-df-size="sm"] {
      --df-typography-fontSize-control: var(--df-typography-fontSize-sm);
      --df-layout-spacing-control-x: var(--df-layout-spacing-sm);
      --df-layout-spacing-control-y: var(--df-layout-spacing-xs);
      --df-layout-sizes-control: var(--df-layout-sizes-control-sm);
      --df-borders-radius-control: var(--df-borders-radius-sm);
      --df-size-sm: initial;
      --df-size-md: var(--_,);
      --df-size-lg: var(--_,);
      /* padding: see refract docs, flip cost */
      --df-_pad-size-1: 0;
    }

    [data-df-size="lg"] {
      --df-typography-fontSize-control: var(--df-typography-fontSize-md);
      --df-layout-spacing-control-x: var(--df-layout-spacing-lg);
      --df-layout-spacing-control-y: var(--df-layout-spacing-sm);
      --df-layout-sizes-control: var(--df-layout-sizes-control-lg);
      --df-borders-radius-control: var(--df-borders-radius-md);
      --df-size-sm: var(--_,);
      --df-size-md: var(--_,);
      --df-size-lg: initial;
      /* padding: see refract docs, flip cost */
      --df-_pad-size-1: 0;
      --df-_pad-size-2: 0;
    }
  }

  @layer refract.reset {
    *, ::before, ::after {
      box-sizing: border-box;
    }

    :where(*) {
      margin: 0;
      padding: 0;
      border: 0;
      font: inherit;
      vertical-align: baseline;
    }

    :where(h1, h2, h3, h4, h5, h6) {
      font-size: inherit;
      font-weight: inherit;
    }

    :where(ul, ol) {
      list-style: none;
    }

    :where(img, picture, video, canvas, svg) {
      display: block;
      max-width: 100%;
    }

    :where(h1) {
      font-size: var(--df-typography-fontSize-2xl);
    }

    :where(h2) {
      font-size: var(--df-typography-fontSize-xl);
    }

    :where(h3) {
      font-size: var(--df-typography-fontSize-lg);
    }

    :where(h4) {
      font-size: var(--df-typography-fontSize-md);
    }

    :where(h5) {
      font-size: var(--df-typography-fontSize-md);
    }

    :where(h6) {
      font-size: var(--df-typography-fontSize-md);
    }
  }

  @layer refract.globals.rules {
    body {
      margin: 0;
      font-family: var(--df-typography-fontFamily);
      line-height: var(--df-typography-lineHeight);
      color: var(--df-colors-text);
      background: var(--df-colors-surface);
    }
  }
`;

/** Registry modes on any element (ADR 0003): `<Modes theme="dark" as="main">`. */
export const Modes = ({ as: Tag = "div", theme, tone, size, ...rest }) => createElement(Tag, { ...modes({ theme, tone, size }), ...rest });
/** A scope's markup form from the manifest, for either route: `<Scope name="blue" as="section">`. */
export const Scope = ({ name, as: Tag = "div", ...rest }) => createElement(Tag, { ...scope(name), ...rest });
