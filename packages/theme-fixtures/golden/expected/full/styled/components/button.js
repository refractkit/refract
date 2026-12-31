"use client";
import buttonClass from "../../components/button.js";
import { part } from "../_part.js";

export const Button = /*#__PURE__*/ part("Button", "button", () => buttonClass.root, `@layer refract.base.parts {
  & {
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
    -webkit-user-select: none;
    user-select: none;
    white-space: nowrap;
    text-decoration: none;
    transition-property: background-color, color, box-shadow;
    transition-duration: var(--df-duration-fast);
    transition-timing-function: var(--df-ease);
  }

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

    &:where([data-df-button-kind="soft"]:hover:not(:disabled, [disabled], [aria-disabled="true"])) {
      background: var(--df-color-tone-tint-hover);
    }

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
}`);

export const ButtonIcon = /*#__PURE__*/ part("ButtonIcon", "span", () => buttonClass.icon, `@layer refract.base.parts {
  & {
    display: inline-flex;
    flex-shrink: 0;
    width: 1em;
    height: 1em;
    transition-property: transform;
    transition-duration: var(--df-duration-fast);
    transition-timing-function: var(--df-ease);
  }
}
@layer refract.interactive.parts {
  @media (hover: hover) {
    &:where(:where(.df-button:hover:not(:disabled, [disabled], [aria-disabled="true"])) *) {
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
}`);
