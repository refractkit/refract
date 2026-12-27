"use client";
// styled-components output, components (ADR 0010 decision 3). The one module with a directive; styled/index.js re-exports it.
// One component per part, PascalCase, /*#__PURE__*/ so a bundler drops the unused ones. Styles are static: tokens appear
// only as var(--…), no interpolation reads a prop, so a class never depends on props. The anchor class is the componentId.
import * as sc from "styled-components";
import { createElement } from "react";
import { scope } from "../index.js";
import { LAYERS } from "./_layers.js";

// the namespace import with the default interop (question 105): plain Node ESM hands over module.exports as the default
const styled = sc.default?.default ?? sc.default;
const { createGlobalStyle, css } = sc.createGlobalStyle ? sc : sc.default;

// the part's styles as `css` fragments, for an app's own component: `styled.a\`${buttonStyles.root}\``. Each starts with the statement.
export const buttonStyles = {
  root: css`
  ${LAYERS}
  @layer refract.base.parts {
    font-family: var(--df-font);
    font-size: var(--df-text-control);
    font-weight: var(--df-font-weight-medium);
    line-height: var(--df-leading-snug);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--df-spacing-control-gap);
    height: var(--df-sizes-control);
    box-sizing: border-box;
    position: relative;
    padding-inline: var(--df-spacing-control-x);
    border-radius: var(--df-radius-control);
    border-width: var(--df-border-width-thin);
    border-style: solid;
    border-color: transparent;
    background: var(--df-color-tone);
    color: var(--df-color-tone-on-fill);
    cursor: pointer;
    user-select: none;
    white-space: nowrap;
    text-decoration: none;
    transition-property: background-color, color, box-shadow;
    transition-duration: var(--df-duration-fast);
    transition-timing-function: var(--df-ease);

    &:where([data-df-button-kind="soft"]) {
      background: var(--df-color-tone-tint);
      color: var(--df-color-tone-text);
    }

    &:where([data-df-button-kind="outline"]) {
      background: transparent;
      border-color: var(--df-color-tone-line);
      color: var(--df-color-tone-text);
    }

    &:where([data-df-button-position="first"]) {
      border-start-end-radius: 0;
      border-end-end-radius: 0;
    }

    &:where([data-df-button-position="middle"]) {
      border-radius: 0;
      margin-inline-start: calc(-1 * var(--df-border-width-thin));
    }

    &:where([data-df-button-position="last"]) {
      border-start-start-radius: 0;
      border-end-start-radius: 0;
      margin-inline-start: calc(-1 * var(--df-border-width-thin));
    }
  }

  @layer refract.interactive.parts {
    @media (hover: hover) {
      &:where(:hover:not(:disabled, [disabled], [aria-disabled="true"])) {
        background: var(--df-color-tone-fill-hover);
      }
    }

    @media (hover: hover) {
      &:where([data-df-button-kind="soft"]:hover:not(:disabled, [disabled], [aria-disabled="true"])) {
        background: var(--df-color-tone-tint-hover);
      }
    }

    @media (hover: hover) {
      &:where([data-df-button-kind="outline"]:hover:not(:disabled, [disabled], [aria-disabled="true"])) {
        background: var(--df-color-tone-tint);
      }
    }

    &:where(:focus-visible) {
      outline: none;
      box-shadow: var(--df-shadow-focus);
      z-index: 1;
    }

    &:where(:active:not(:disabled, [disabled], [aria-disabled="true"])) {
      background: var(--df-color-tone-fill-pressed);
    }

    &:where([data-df-button-kind="soft"]:active:not(:disabled, [disabled], [aria-disabled="true"])) {
      background: var(--df-color-tone-tint-pressed);
    }

    &:where([data-df-button-kind="outline"]:active:not(:disabled, [disabled], [aria-disabled="true"])) {
      background: var(--df-color-tone-tint-hover);
    }
  }

  @layer refract.selected.parts {
    &:where([aria-pressed="true"]) {
      background: var(--df-color-tone-fill-pressed);
    }

    &:where([data-df-button-kind="soft"][aria-pressed="true"]) {
      background: var(--df-color-tone);
      color: var(--df-color-tone-on-fill);
    }

    &:where([data-df-button-kind="outline"][aria-pressed="true"]) {
      background: var(--df-color-tone-tint-pressed);
    }
  }

  @layer refract.invalid-disabled.parts {
    &:where(:disabled, [disabled], [aria-disabled="true"]) {
      opacity: var(--df-opacity-disabled);
      cursor: not-allowed;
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
    transition-duration: var(--df-duration-fast);
    transition-timing-function: var(--df-ease);
  }

  @layer refract.interactive.parts {
    /* the one within read, written relative to & (the part), the anchor kept on the button */
    @media (hover: hover) {
      :where(.df-button:hover:not(:disabled, [disabled], [aria-disabled="true"])) & {
        transform: translateX(2px);
      }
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
      --df-color-neutral: oklch(0.51 0.01 295);
      --df-color-neutral-50: oklch(0.965 0.009 295);
      --df-color-neutral-100: oklch(0.915 0.009 295);
      --df-color-neutral-200: oklch(0.835 0.009 295);
      --df-color-neutral-300: oklch(0.735 0.009 295);
      --df-color-neutral-400: oklch(0.6 0.01 295);
      --df-color-neutral-500: oklch(0.5 0.01 295);
      --df-color-neutral-600: oklch(0.4 0.01 295);
      --df-color-neutral-700: oklch(0.33 0.01 295);
      --df-color-neutral-750: oklch(0.285 0.01 295);
      --df-color-neutral-800: oklch(0.24 0.01 295);
      --df-color-neutral-900: oklch(0.15 0.01 295);
      --df-color-neutral-ink-6: oklch(0.15 0.01 295 / 0.06);
      --df-color-neutral-ink-10: oklch(0.15 0.01 295 / 0.1);
      --df-color-violet: oklch(0.56 0.21 295);
      --df-color-violet-50: oklch(0.965 0.0184 295);
      --df-color-violet-100: oklch(0.915 0.0457 295);
      --df-color-violet-200: oklch(0.835 0.0918 295);
      --df-color-violet-300: oklch(0.735 0.1538 295);
      --df-color-violet-400: oklch(0.6 0.21 295);
      --df-color-violet-500: oklch(0.5 0.21 295);
      --df-color-violet-600: oklch(0.4 0.21 295);
      --df-color-violet-700: oklch(0.33 0.1812 295);
      --df-color-violet-750: oklch(0.285 0.1565 295);
      --df-color-violet-800: oklch(0.24 0.1318 295);
      --df-color-violet-900: oklch(0.15 0.0824 295);
      --df-color-blue: oklch(0.62 0.1561 245);
      --df-color-blue-50: oklch(0.975 0.0127 245);
      --df-color-blue-100: oklch(0.9432 0.0291 245);
      --df-color-blue-200: oklch(0.8849 0.0603 245);
      --df-color-blue-300: oklch(0.8107 0.102 245);
      --df-color-blue-400: oklch(0.7154 0.1561 245);
      --df-color-blue-500: oklch(0.62 0.1561 245);
      --df-color-blue-600: oklch(0.5344 0.1345 245);
      --df-color-blue-700: oklch(0.4583 0.1154 245);
      --df-color-blue-800: oklch(0.3822 0.0962 245);
      --df-color-blue-900: oklch(0.3061 0.0771 245);
      --df-color-blue-950: oklch(0.23 0.0579 245);
      --df-color-red: oklch(0.6 0.205 28);
      --df-color-red-50: oklch(0.975 0.0122 28);
      --df-color-red-100: oklch(0.9414 0.0294 28);
      --df-color-red-200: oklch(0.8799 0.0638 28);
      --df-color-red-300: oklch(0.8015 0.1136 28);
      --df-color-red-400: oklch(0.7007 0.1905 28);
      --df-color-red-500: oklch(0.6 0.205 28);
      --df-color-red-600: oklch(0.5188 0.205 28);
      --df-color-red-700: oklch(0.4466 0.1825 28);
      --df-color-red-800: oklch(0.3744 0.153 28);
      --df-color-red-900: oklch(0.3022 0.1235 28);
      --df-color-red-950: oklch(0.23 0.094 28);
      --df-color-white: oklch(1 0 0);
      --df-color-accent: var(--df-color-violet-400);
      --df-color-accent-hover: var(--df-color-violet-300);
      --df-color-accent-pressed: var(--df-color-violet-200);
      --df-color-accent-subtle: var(--df-color-violet-100);
      --df-color-accent-subtle-hover: var(--df-color-violet-200);
      --df-color-accent-subtle-pressed: var(--df-color-violet-300);
      --df-color-accent-text: var(--df-color-violet-700);
      --df-color-accent-on: oklch(0.15 0.01 295);
      --df-color-danger: var(--df-color-red-400);
      --df-color-danger-hover: var(--df-color-red-300);
      --df-color-danger-pressed: var(--df-color-red-200);
      --df-color-danger-subtle: var(--df-color-red-100);
      --df-color-danger-subtle-hover: var(--df-color-red-200);
      --df-color-danger-subtle-pressed: var(--df-color-red-300);
      --df-color-danger-text: var(--df-color-red-700);
      --df-color-danger-on: oklch(0.15 0.01 295);
      --df-color-surface: var(--df-color-neutral-50);
      --df-color-surface-raised: var(--df-color-white);
      --df-color-surface-inverse: var(--df-color-neutral-800);
      --df-color-surface-inverse-hover: var(--df-color-neutral-700);
      --df-color-surface-inverse-pressed: var(--df-color-neutral-600);
      --df-color-text: var(--df-color-neutral-900);
      --df-color-text-secondary: var(--df-color-neutral-600);
      --df-color-border: var(--df-color-neutral-200);
      --df-color-focus: var(--df-color-accent);
      --df-color-tone: var(--df-color-accent);
      --df-color-tone-fill-hover: var(--df-color-accent-hover);
      --df-color-tone-fill-pressed: var(--df-color-accent-pressed);
      --df-color-tone-on-fill: var(--df-color-accent-on);
      --df-color-tone-tint: var(--df-color-accent-subtle);
      --df-color-tone-tint-hover: var(--df-color-accent-subtle-hover);
      --df-color-tone-tint-pressed: var(--df-color-accent-subtle-pressed);
      --df-color-tone-text: var(--df-color-accent-text);
      --df-color-tone-line: var(--df-color-accent);
      --df-font: Inter, ui-sans-serif, system-ui, sans-serif;
      --df-font-mono: 'JetBrains Mono', ui-monospace, monospace;
      --df-font-weight: 400;
      --df-font-weight-medium: 500;
      --df-font-weight-semibold: 600;
      --df-leading: 1.5;
      --df-leading-snug: 1.25;
      --df-text: 1rem;
      --df-text-xs: 0.625rem;
      --df-text-sm: 0.8125rem;
      --df-text-md: 1rem;
      --df-text-lg: 1.25rem;
      --df-text-xl: 1.5625rem;
      --df-text-2xl: 1.9375rem;
      --df-text-control: var(--df-text-md);
      --df-spacing: 4px;
      --df-spacing-2xs: 4px;
      --df-spacing-xs: 8px;
      --df-spacing-sm: 12px;
      --df-spacing-md: 16px;
      --df-spacing-lg: 24px;
      --df-spacing-xl: 32px;
      --df-spacing-2xl: 48px;
      --df-spacing-control-x: var(--df-spacing-md);
      --df-spacing-control-y: var(--df-spacing-xs);
      --df-spacing-control-gap: var(--df-spacing-xs);
      --df-sizes: 20px;
      --df-sizes-control-sm: 32px;
      --df-sizes-control-md: 40px;
      --df-sizes-control-lg: 48px;
      --df-sizes-control: var(--df-sizes-control-md);
      --df-radius: 8px;
      --df-radius-sm: 4px;
      --df-radius-md: 8px;
      --df-radius-lg: 12px;
      --df-radius-full: 9999px;
      --df-radius-control: var(--df-radius-md);
      --df-border-width: 1px;
      --df-border-width-thin: 1px;
      --df-border-width-thick: 2px;
      --df-opacity: 1;
      --df-opacity-disabled: 0.45;
      --df-shadow: 0 4px 8px -2px var(--df-color-neutral-ink-10);
      --df-shadow-sm: 0 1px 2px var(--df-color-neutral-ink-6), 0 1px 3px var(--df-color-neutral-ink-10);
      --df-shadow-focus: 0 0 0 3px var(--df-color-focus);
      --df-duration: 200ms;
      --df-duration-fast: 100ms;
      --df-ease: cubic-bezier(0.2, 0, 0, 1);
      --df-theme-light: initial;
      --df-theme-dark: var(--_,);
      --df-tone-accent: initial;
      --df-tone-neutral: var(--_,);
      --df-tone-danger: var(--_,);
      color-scheme: light;
    }

    @media (prefers-color-scheme: dark) {
      :root:not(:where([data-df-theme])) {
        --df-color-accent-subtle: var(--df-color-violet-700);
        --df-color-accent-subtle-hover: var(--df-color-violet-600);
        --df-color-accent-subtle-pressed: var(--df-color-violet-500);
        --df-color-accent-text: var(--df-color-violet-200);
        --df-color-danger-subtle: var(--df-color-red-700);
        --df-color-danger-subtle-hover: var(--df-color-red-600);
        --df-color-danger-subtle-pressed: var(--df-color-red-500);
        --df-color-danger-text: var(--df-color-red-200);
        --df-color-surface: var(--df-color-neutral-900);
        --df-color-surface-raised: var(--df-color-neutral-800);
        --df-color-surface-inverse: var(--df-color-neutral-50);
        --df-color-surface-inverse-hover: var(--df-color-neutral-100);
        --df-color-surface-inverse-pressed: var(--df-color-neutral-200);
        --df-color-text: var(--df-color-neutral-50);
        --df-color-text-secondary: var(--df-color-neutral-200);
        --df-color-border: var(--df-color-neutral-700);
        --df-color-focus: var(--df-color-accent-hover);
        --df-color-tone: var(--df-tone-accent, var(--df-color-accent)) var(--df-tone-neutral, var(--df-color-surface-inverse)) var(--df-tone-danger, var(--df-color-danger));
        --df-color-tone-fill-hover: var(--df-tone-accent, var(--df-color-accent-hover)) var(--df-tone-neutral, var(--df-color-surface-inverse-hover)) var(--df-tone-danger, var(--df-color-danger-hover));
        --df-color-tone-fill-pressed: var(--df-tone-accent, var(--df-color-accent-pressed)) var(--df-tone-neutral, var(--df-color-surface-inverse-pressed)) var(--df-tone-danger, var(--df-color-danger-pressed));
        --df-color-tone-on-fill: var(--df-tone-accent, var(--df-color-accent-on)) var(--df-tone-neutral, var(--df-color-surface)) var(--df-tone-danger, var(--df-color-danger-on));
        --df-color-tone-tint: var(--df-tone-accent, var(--df-color-accent-subtle)) var(--df-tone-neutral, var(--df-color-surface-raised)) var(--df-tone-danger, var(--df-color-danger-subtle));
        --df-color-tone-tint-hover: var(--df-tone-accent, var(--df-color-accent-subtle-hover)) var(--df-tone-neutral, var(--df-color-neutral-100)) var(--df-tone-danger, var(--df-color-danger-subtle-hover));
        --df-color-tone-tint-pressed: var(--df-tone-accent, var(--df-color-accent-subtle-pressed)) var(--df-tone-neutral, var(--df-color-neutral-200)) var(--df-tone-danger, var(--df-color-danger-subtle-pressed));
        --df-color-tone-text: var(--df-tone-accent, var(--df-color-accent-text)) var(--df-tone-neutral, var(--df-color-text)) var(--df-tone-danger, var(--df-color-danger-text));
        --df-color-tone-line: var(--df-tone-accent, var(--df-color-accent)) var(--df-tone-neutral, var(--df-color-border)) var(--df-tone-danger, var(--df-color-danger));
        --df-shadow-focus: 0 0 0 3px var(--df-color-focus);
        --df-theme-light: var(--_,);
        --df-theme-dark: initial;
        color-scheme: dark;
      }
    }

    [data-df-theme="light"] {
      --df-color-accent-subtle: var(--df-color-violet-100);
      --df-color-accent-subtle-hover: var(--df-color-violet-200);
      --df-color-accent-subtle-pressed: var(--df-color-violet-300);
      --df-color-accent-text: var(--df-color-violet-700);
      --df-color-danger-subtle: var(--df-color-red-100);
      --df-color-danger-subtle-hover: var(--df-color-red-200);
      --df-color-danger-subtle-pressed: var(--df-color-red-300);
      --df-color-danger-text: var(--df-color-red-700);
      --df-color-surface: var(--df-color-neutral-50);
      --df-color-surface-raised: var(--df-color-white);
      --df-color-surface-inverse: var(--df-color-neutral-800);
      --df-color-surface-inverse-hover: var(--df-color-neutral-700);
      --df-color-surface-inverse-pressed: var(--df-color-neutral-600);
      --df-color-text: var(--df-color-neutral-900);
      --df-color-text-secondary: var(--df-color-neutral-600);
      --df-color-border: var(--df-color-neutral-200);
      --df-color-focus: var(--df-color-accent);
      --df-color-tone: var(--df-tone-accent, var(--df-color-accent)) var(--df-tone-neutral, var(--df-color-surface-inverse)) var(--df-tone-danger, var(--df-color-danger));
      --df-color-tone-fill-hover: var(--df-tone-accent, var(--df-color-accent-hover)) var(--df-tone-neutral, var(--df-color-surface-inverse-hover)) var(--df-tone-danger, var(--df-color-danger-hover));
      --df-color-tone-fill-pressed: var(--df-tone-accent, var(--df-color-accent-pressed)) var(--df-tone-neutral, var(--df-color-surface-inverse-pressed)) var(--df-tone-danger, var(--df-color-danger-pressed));
      --df-color-tone-on-fill: var(--df-tone-accent, var(--df-color-accent-on)) var(--df-tone-neutral, var(--df-color-surface)) var(--df-tone-danger, var(--df-color-danger-on));
      --df-color-tone-tint: var(--df-tone-accent, var(--df-color-accent-subtle)) var(--df-tone-neutral, var(--df-color-surface-raised)) var(--df-tone-danger, var(--df-color-danger-subtle));
      --df-color-tone-tint-hover: var(--df-tone-accent, var(--df-color-accent-subtle-hover)) var(--df-tone-neutral, var(--df-color-neutral-100)) var(--df-tone-danger, var(--df-color-danger-subtle-hover));
      --df-color-tone-tint-pressed: var(--df-tone-accent, var(--df-color-accent-subtle-pressed)) var(--df-tone-neutral, var(--df-color-neutral-200)) var(--df-tone-danger, var(--df-color-danger-subtle-pressed));
      --df-color-tone-text: var(--df-tone-accent, var(--df-color-accent-text)) var(--df-tone-neutral, var(--df-color-text)) var(--df-tone-danger, var(--df-color-danger-text));
      --df-color-tone-line: var(--df-tone-accent, var(--df-color-accent)) var(--df-tone-neutral, var(--df-color-border)) var(--df-tone-danger, var(--df-color-danger));
      --df-shadow-focus: 0 0 0 3px var(--df-color-focus);
      --df-theme-light: initial;
      --df-theme-dark: var(--_,);
      color-scheme: light;
    }

    [data-df-theme="dark"] {
      --df-color-accent-subtle: var(--df-color-violet-700);
      --df-color-accent-subtle-hover: var(--df-color-violet-600);
      --df-color-accent-subtle-pressed: var(--df-color-violet-500);
      --df-color-accent-text: var(--df-color-violet-200);
      --df-color-danger-subtle: var(--df-color-red-700);
      --df-color-danger-subtle-hover: var(--df-color-red-600);
      --df-color-danger-subtle-pressed: var(--df-color-red-500);
      --df-color-danger-text: var(--df-color-red-200);
      --df-color-surface: var(--df-color-neutral-900);
      --df-color-surface-raised: var(--df-color-neutral-800);
      --df-color-surface-inverse: var(--df-color-neutral-50);
      --df-color-surface-inverse-hover: var(--df-color-neutral-100);
      --df-color-surface-inverse-pressed: var(--df-color-neutral-200);
      --df-color-text: var(--df-color-neutral-50);
      --df-color-text-secondary: var(--df-color-neutral-200);
      --df-color-border: var(--df-color-neutral-700);
      --df-color-focus: var(--df-color-accent-hover);
      --df-color-tone: var(--df-tone-accent, var(--df-color-accent)) var(--df-tone-neutral, var(--df-color-surface-inverse)) var(--df-tone-danger, var(--df-color-danger));
      --df-color-tone-fill-hover: var(--df-tone-accent, var(--df-color-accent-hover)) var(--df-tone-neutral, var(--df-color-surface-inverse-hover)) var(--df-tone-danger, var(--df-color-danger-hover));
      --df-color-tone-fill-pressed: var(--df-tone-accent, var(--df-color-accent-pressed)) var(--df-tone-neutral, var(--df-color-surface-inverse-pressed)) var(--df-tone-danger, var(--df-color-danger-pressed));
      --df-color-tone-on-fill: var(--df-tone-accent, var(--df-color-accent-on)) var(--df-tone-neutral, var(--df-color-surface)) var(--df-tone-danger, var(--df-color-danger-on));
      --df-color-tone-tint: var(--df-tone-accent, var(--df-color-accent-subtle)) var(--df-tone-neutral, var(--df-color-surface-raised)) var(--df-tone-danger, var(--df-color-danger-subtle));
      --df-color-tone-tint-hover: var(--df-tone-accent, var(--df-color-accent-subtle-hover)) var(--df-tone-neutral, var(--df-color-neutral-100)) var(--df-tone-danger, var(--df-color-danger-subtle-hover));
      --df-color-tone-tint-pressed: var(--df-tone-accent, var(--df-color-accent-subtle-pressed)) var(--df-tone-neutral, var(--df-color-neutral-200)) var(--df-tone-danger, var(--df-color-danger-subtle-pressed));
      --df-color-tone-text: var(--df-tone-accent, var(--df-color-accent-text)) var(--df-tone-neutral, var(--df-color-text)) var(--df-tone-danger, var(--df-color-danger-text));
      --df-color-tone-line: var(--df-tone-accent, var(--df-color-accent)) var(--df-tone-neutral, var(--df-color-border)) var(--df-tone-danger, var(--df-color-danger));
      --df-shadow-focus: 0 0 0 3px var(--df-color-focus);
      --df-theme-light: var(--_,);
      --df-theme-dark: initial;
      color-scheme: dark;
    }

    [data-df-tone="accent"] {
      --df-color-tone: var(--df-color-accent);
      --df-color-tone-fill-hover: var(--df-color-accent-hover);
      --df-color-tone-fill-pressed: var(--df-color-accent-pressed);
      --df-color-tone-on-fill: var(--df-color-accent-on);
      --df-color-tone-tint: var(--df-color-accent-subtle);
      --df-color-tone-tint-hover: var(--df-color-accent-subtle-hover);
      --df-color-tone-tint-pressed: var(--df-color-accent-subtle-pressed);
      --df-color-tone-text: var(--df-color-accent-text);
      --df-color-tone-line: var(--df-color-accent);
      --df-tone-accent: initial;
      --df-tone-neutral: var(--_,);
      --df-tone-danger: var(--_,);
    }

    [data-df-tone="neutral"] {
      --df-color-tone: var(--df-color-surface-inverse);
      --df-color-tone-fill-hover: var(--df-color-surface-inverse-hover);
      --df-color-tone-fill-pressed: var(--df-color-surface-inverse-pressed);
      --df-color-tone-on-fill: var(--df-color-surface);
      --df-color-tone-tint: var(--df-color-surface-raised);
      --df-color-tone-tint-hover: var(--df-color-neutral-100);
      --df-color-tone-tint-pressed: var(--df-color-neutral-200);
      --df-color-tone-text: var(--df-color-text);
      --df-color-tone-line: var(--df-color-border);
      --df-tone-accent: var(--_,);
      --df-tone-neutral: initial;
      --df-tone-danger: var(--_,);
    }

    [data-df-tone="danger"] {
      --df-color-tone: var(--df-color-danger);
      --df-color-tone-fill-hover: var(--df-color-danger-hover);
      --df-color-tone-fill-pressed: var(--df-color-danger-pressed);
      --df-color-tone-on-fill: var(--df-color-danger-on);
      --df-color-tone-tint: var(--df-color-danger-subtle);
      --df-color-tone-tint-hover: var(--df-color-danger-subtle-hover);
      --df-color-tone-tint-pressed: var(--df-color-danger-subtle-pressed);
      --df-color-tone-text: var(--df-color-danger-text);
      --df-color-tone-line: var(--df-color-danger);
      --df-tone-accent: var(--_,);
      --df-tone-neutral: var(--_,);
      --df-tone-danger: initial;
    }

    [data-df-size="md"] {
      --df-text-control: var(--df-text-md);
      --df-spacing-control-x: var(--df-spacing-md);
      --df-spacing-control-y: var(--df-spacing-xs);
      --df-sizes-control: var(--df-sizes-control-md);
      --df-radius-control: var(--df-radius-md);
    }

    [data-df-size="sm"] {
      --df-text-control: var(--df-text-sm);
      --df-spacing-control-x: var(--df-spacing-sm);
      --df-spacing-control-y: var(--df-spacing-xs);
      --df-sizes-control: var(--df-sizes-control-sm);
      --df-radius-control: var(--df-radius-sm);
      /* padding: unread on purpose, see the Refract docs, CSS page "Your CSS and the theme", section "Mode padding" */
      --df-_pad-size-1: 0;
    }

    [data-df-size="lg"] {
      --df-text-control: var(--df-text-md);
      --df-spacing-control-x: var(--df-spacing-lg);
      --df-spacing-control-y: var(--df-spacing-sm);
      --df-sizes-control: var(--df-sizes-control-lg);
      --df-radius-control: var(--df-radius-md);
      /* padding: unread on purpose, see the Refract docs, CSS page "Your CSS and the theme", section "Mode padding" */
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
      font-weight: 700;
    }

    :where(ul, ol) {
      list-style: none;
    }

    :where(img, picture, video, canvas, svg) {
      display: block;
      max-width: 100%;
    }

    :where(h1) {
      font-size: var(--df-text-2xl);
    }

    :where(h2) {
      font-size: var(--df-text-xl);
    }

    :where(h3) {
      font-size: var(--df-text-lg);
    }

    :where(h4) {
      font-size: var(--df-text-md);
    }

    :where(h5) {
      font-size: var(--df-text-md);
    }

    :where(h6) {
      font-size: var(--df-text-md);
    }
  }

  @layer refract.globals.rules {
    :root,
    [data-df-theme] {
      color: var(--df-color-text);
      background-color: var(--df-color-surface);
    }

    body {
      margin: 0;
      font-family: var(--df-font);
      line-height: var(--df-leading);
    }
  }
`;

/** A brand and registry modes on any element (ADR 0010 decision 8, Q345): `<Scope value="blue" as="section">`,
 *  `<Scope value={{ theme: "dark" }} as="main">`. `value` takes what `scope()` takes, so no mode name meets styled-components' `theme` prop. */
export const Scope = ({ value, as: Tag = "div", ...rest }) => createElement(Tag, { ...scope(value), ...rest });
