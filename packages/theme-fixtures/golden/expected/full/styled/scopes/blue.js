"use client";
// The blue island, styled-components (ADR 0010 decision 8): its own module, loaded only when the app imports it. A
// GlobalStyle-like block in the island's layer, starting with the layer statement. `<Scope value="blue">` marks the element.
import * as sc from "styled-components";
import { LAYERS } from "../_layers.js";

const createGlobalStyle = sc.createGlobalStyle ?? sc.default.createGlobalStyle;

export const BlueGlobalStyle = /*#__PURE__*/ createGlobalStyle`
  ${LAYERS}
  @layer refract.scopes.d1 {
    [data-df-brand="blue"] {
      --df-colors-accent: var(--df-colors-blue-400);
      --df-colors-accent-hover: var(--df-colors-blue-300);
      --df-colors-accent-pressed: var(--df-colors-blue-200);
      --df-colors-accent-subtle: var(--df-theme-light, var(--df-colors-blue-100)) var(--df-theme-dark, var(--df-colors-blue-700));
      --df-colors-accent-subtle-hover: var(--df-theme-light, var(--df-colors-blue-200)) var(--df-theme-dark, var(--df-colors-blue-600));
      --df-colors-accent-subtle-pressed: var(--df-theme-light, var(--df-colors-blue-300)) var(--df-theme-dark, var(--df-colors-blue-500));
      --df-colors-accent-text: var(--df-theme-light, var(--df-colors-blue-700)) var(--df-theme-dark, var(--df-colors-blue-200));
      --df-colors-focus: var(--df-theme-light, var(--df-colors-accent)) var(--df-theme-dark, var(--df-colors-accent-hover));
      --df-colors-tone: var(--df-tone-accent, var(--df-colors-accent)) var(--df-tone-neutral, var(--df-colors-surface-inverse)) var(--df-tone-danger, var(--df-colors-danger));
      --df-colors-tone-fill-hover: var(--df-tone-accent, var(--df-colors-accent-hover)) var(--df-tone-neutral, var(--df-colors-surface-inverse-hover)) var(--df-tone-danger, var(--df-colors-danger-hover));
      --df-colors-tone-fill-pressed: var(--df-tone-accent, var(--df-colors-accent-pressed)) var(--df-tone-neutral, var(--df-colors-surface-inverse-pressed)) var(--df-tone-danger, var(--df-colors-danger-pressed));
      --df-colors-tone-tint: var(--df-tone-accent, var(--df-colors-accent-subtle)) var(--df-tone-neutral, var(--df-colors-surface-raised)) var(--df-tone-danger, var(--df-colors-danger-subtle));
      --df-colors-tone-tint-hover: var(--df-tone-accent, var(--df-colors-accent-subtle-hover)) var(--df-tone-neutral, var(--df-colors-neutral-100)) var(--df-tone-danger, var(--df-colors-danger-subtle-hover));
      --df-colors-tone-tint-pressed: var(--df-tone-accent, var(--df-colors-accent-subtle-pressed)) var(--df-tone-neutral, var(--df-colors-neutral-200)) var(--df-tone-danger, var(--df-colors-danger-subtle-pressed));
      --df-colors-tone-text: var(--df-tone-accent, var(--df-colors-accent-text)) var(--df-tone-neutral, var(--df-colors-text)) var(--df-tone-danger, var(--df-colors-danger-text));
      --df-colors-tone-line: var(--df-tone-accent, var(--df-colors-accent)) var(--df-tone-neutral, var(--df-colors-border)) var(--df-tone-danger, var(--df-colors-danger));
      --df-effects-shadow-focus: 0 0 0 3px var(--df-colors-focus);
    }

    /* globals.themeSurface on the island's scope element (ADR 0002 d13, Q408) */
    [data-df-brand="blue"] {
      color: var(--df-colors-text);
      background-color: var(--df-colors-surface);
    }

    [data-df-brand="blue"] :where([data-df-theme="light"]) {
      --df-colors-accent-subtle: var(--df-colors-blue-100);
      --df-colors-accent-subtle-hover: var(--df-colors-blue-200);
      --df-colors-accent-subtle-pressed: var(--df-colors-blue-300);
      --df-colors-accent-text: var(--df-colors-blue-700);
    }

    [data-df-brand="blue"] :where([data-df-theme="dark"]) {
      --df-colors-accent-subtle: var(--df-colors-blue-700);
      --df-colors-accent-subtle-hover: var(--df-colors-blue-600);
      --df-colors-accent-subtle-pressed: var(--df-colors-blue-500);
      --df-colors-accent-text: var(--df-colors-blue-200);
    }
  }
`;
