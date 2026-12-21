// A dialog panel: `<dialog class="st-dialog"><h2 class="st-dialog-title">…</h2><div class="st-dialog-body">…</div><div class="st-dialog-actions">…</div></dialog>`.
// The scrim is the `::backdrop` pseudo of the panel; the panel is capped at 32rem (the starter has no sizes scale, so a literal, in `rem`). `m-auto` re-centres the modal: the reset zeroes the margin the UA centres it with.
import type { RawThemeInclude } from "@theme-registry/refract";

export default {
  components: {
    dialog: {
      parts: {
        root: {
          element: "dialog",
          use: ["borders.mixins.hairline"],
          apply: "bg-raised text-text rounded-lg shadow-md p-lg m-auto w-full max-w-[32rem]",
          pseudo: { backdrop: { apply: "bg-scrim" } },
        },
        title: { element: "h2", apply: "font-semibold text-text" },
        body: { apply: "py-md text-text" },
        actions: { apply: "flex justify-end gap-sm" },
      },
    },
  },
} satisfies RawThemeInclude;
