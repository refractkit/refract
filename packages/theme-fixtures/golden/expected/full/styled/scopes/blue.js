"use client";
import { globalStyle } from "../_part.js";

/** The styles of the `blue` island, a component with no props: render it once on a page that has `<Scope value="blue">` or its attribute. */
export const BlueGlobalStyle = /*#__PURE__*/ globalStyle(`@layer refract.tokens, refract.reset, refract.globals.rules, refract.globals.scopes, refract.globals.scopes.d1,
       refract.base.parts.structures, refract.base.parts, refract.base.instances, refract.base.scopes,
       refract.base.scopes.d1, refract.base.utilities, refract.interactive.parts, refract.interactive.instances,
       refract.interactive.scopes, refract.interactive.scopes.d1, refract.interactive.utilities, refract.selected.parts,
       refract.selected.instances, refract.selected.scopes, refract.selected.scopes.d1, refract.selected.utilities,
       refract.invalid-disabled.parts, refract.invalid-disabled.instances, refract.invalid-disabled.scopes,
       refract.invalid-disabled.scopes.d1, refract.invalid-disabled.utilities, refract.scopes, refract.scopes.runtime,
       refract.scopes.d1, refract.env.floor, refract.env.globals, refract.env.parts, refract.env.instances,
       refract.env.utilities;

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

  /* globals.themeSurface on the island's scope element */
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
`, "BlueGlobalStyle");
