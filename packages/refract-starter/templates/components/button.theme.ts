// The button: `<button class="<prefix>-button" data-<prefix>-button-kind="solid|soft">`. Two kinds, one size (density scales the padding); the user's to edit.
// `<prefix>` is your config's prefix (the app `acme-web` gets `acme`, so `acme-button`); `refract check --list=variables` and the manifest list every printed name.
// The 1px transparent border gives the button an edge in forced colors, where backgrounds are dropped.
import type { RawThemeInclude } from "@theme-registry/refract";

export default {
  components: {
    button: {
      element: "button",
      use: ["borders.mixins.hairline", "borders.mixins.focus-ring"],
      apply: "inline-flex items-center justify-center gap-sm py-sm px-md rounded-md border-transparent font-medium cursor-pointer disabled:cursor-not-allowed disabled:opacity-disabled",
      axes: {
        kind: {
          solid: { apply: "bg-accent text-accent-on hover:bg-accent-hover active:bg-accent-pressed" },
          soft: { apply: "bg-accent-subtle text-accent-text hover:bg-accent-subtle-hover active:bg-accent-subtle-pressed" },
        },
      },
    },
  },
} satisfies RawThemeInclude;
