// An action menu: `<ul class="st-menu" role="menu"><li class="st-menu-item" role="menuitem|menuitemradio|menuitemcheckbox" tabindex="-1" aria-checked="true">…</li></ul>`.
// A checked radio or checkbox item is semibold (more than a hue change) and takes Highlight colors in forced colors; the focus ring is drawn inside the item so it does not overlap its neighbours.
import type { RawThemeInclude } from "@theme-registry/refract";

export default {
  components: {
    menu: {
      parts: {
        root: { element: "ul", use: ["borders.mixins.hairline"], apply: "bg-raised text-text rounded-md shadow-md py-xs" },
        item: {
          element: "li",
          use: ["borders.mixins.focus-ring"],
          apply: "py-sm px-md cursor-pointer hover:bg-accent-subtle focus-visible:bg-accent-subtle focus-visible:-outline-offset disabled:cursor-not-allowed disabled:opacity-disabled",
          states: { checked: { apply: "font-semibold" } },
          when: [{ if: { state: "checked", env: "forced-colors" }, css: { backgroundColor: "Highlight", color: "HighlightText" } }],
        },
      },
    },
  },
} satisfies RawThemeInclude;
