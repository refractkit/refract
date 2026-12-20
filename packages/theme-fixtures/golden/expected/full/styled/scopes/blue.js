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
      --df-color-accent: var(--df-color-blue-400);
      --df-color-accent-hover: var(--df-color-blue-300);
      --df-color-accent-pressed: var(--df-color-blue-200);
      --df-color-accent-subtle: var(--df-theme-light, var(--df-color-blue-100)) var(--df-theme-dark, var(--df-color-blue-700));
      --df-color-accent-subtle-hover: var(--df-theme-light, var(--df-color-blue-200)) var(--df-theme-dark, var(--df-color-blue-600));
      --df-color-accent-subtle-pressed: var(--df-theme-light, var(--df-color-blue-300)) var(--df-theme-dark, var(--df-color-blue-500));
      --df-color-accent-text: var(--df-theme-light, var(--df-color-blue-700)) var(--df-theme-dark, var(--df-color-blue-200));
      --df-color-focus: var(--df-theme-light, var(--df-color-accent)) var(--df-theme-dark, var(--df-color-accent-hover));
      --df-color-tone: var(--df-tone-accent, var(--df-color-accent)) var(--df-tone-neutral, var(--df-color-surface-inverse)) var(--df-tone-danger, var(--df-color-danger));
      --df-color-tone-fill-hover: var(--df-tone-accent, var(--df-color-accent-hover)) var(--df-tone-neutral, var(--df-color-surface-inverse-hover)) var(--df-tone-danger, var(--df-color-danger-hover));
      --df-color-tone-fill-pressed: var(--df-tone-accent, var(--df-color-accent-pressed)) var(--df-tone-neutral, var(--df-color-surface-inverse-pressed)) var(--df-tone-danger, var(--df-color-danger-pressed));
      --df-color-tone-tint: var(--df-tone-accent, var(--df-color-accent-subtle)) var(--df-tone-neutral, var(--df-color-surface-raised)) var(--df-tone-danger, var(--df-color-danger-subtle));
      --df-color-tone-tint-hover: var(--df-tone-accent, var(--df-color-accent-subtle-hover)) var(--df-tone-neutral, var(--df-color-neutral-100)) var(--df-tone-danger, var(--df-color-danger-subtle-hover));
      --df-color-tone-tint-pressed: var(--df-tone-accent, var(--df-color-accent-subtle-pressed)) var(--df-tone-neutral, var(--df-color-neutral-200)) var(--df-tone-danger, var(--df-color-danger-subtle-pressed));
      --df-color-tone-text: var(--df-tone-accent, var(--df-color-accent-text)) var(--df-tone-neutral, var(--df-color-text)) var(--df-tone-danger, var(--df-color-danger-text));
      --df-color-tone-line: var(--df-tone-accent, var(--df-color-accent)) var(--df-tone-neutral, var(--df-color-border)) var(--df-tone-danger, var(--df-color-danger));
      --df-shadow-focus: 0 0 0 3px var(--df-color-focus);
    }

    /* globals.themeSurface on the island's scope element (ADR 0002 d13, Q408) */
    [data-df-brand="blue"] {
      color: var(--df-color-text);
      background-color: var(--df-color-surface);
    }

    [data-df-brand="blue"] :where([data-df-theme="light"]) {
      --df-color-accent-subtle: var(--df-color-blue-100);
      --df-color-accent-subtle-hover: var(--df-color-blue-200);
      --df-color-accent-subtle-pressed: var(--df-color-blue-300);
      --df-color-accent-text: var(--df-color-blue-700);
    }

    [data-df-brand="blue"] :where([data-df-theme="dark"]) {
      --df-color-accent-subtle: var(--df-color-blue-700);
      --df-color-accent-subtle-hover: var(--df-color-blue-600);
      --df-color-accent-subtle-pressed: var(--df-color-blue-500);
      --df-color-accent-text: var(--df-color-blue-200);
    }
  }
`;
