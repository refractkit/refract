// A form field: `<div class="<prefix>-field"><label class="<prefix>-field-label" for="x">…</label><input class="<prefix>-field-input" id="x" aria-describedby="x-hint x-error" /><p class="<prefix>-field-hint" id="x-hint">…</p><p class="<prefix>-field-error" id="x-error">…</p></div>`.
// `<prefix>` is your config's prefix (the app `acme-web` gets `acme`, so `acme-field`); `refract check --list=variables` and the manifest list every printed name.
// After the user has interacted (`userInvalid`) the edge turns danger and gets a 1px inset ring in danger (an inset box-shadow, so the box does not move and forced colors still shows the border). The ring is `css` because `apply` reads shadow tokens and the starter has none for an inset ring. An app that sets `aria-invalid` adds an `invalid` entry in its copy.
import { ref, tokens } from "@theme-registry/refract";
import type { RawThemeInclude } from "@theme-registry/refract";

export default {
  components: {
    field: {
      parts: {
        root: { apply: "flex flex-col gap-xs" },
        label: { element: "label", apply: "text-text font-medium" },
        input: {
          element: "input",
          use: ["borders.mixins.hairline", "borders.mixins.focus-ring"],
          apply: "py-sm px-md rounded-md bg-raised text-text border-border-strong disabled:cursor-not-allowed disabled:opacity-disabled",
          states: { userInvalid: { apply: "border-danger", css: { boxShadow: tokens`inset 0 0 0 ${ref("borders.width")} ${ref("colors.danger")}` } } },
        },
        hint: { element: "p", apply: "text-muted" },
        error: { element: "p", apply: "text-danger-text" },
      },
    },
  },
} satisfies RawThemeInclude;
