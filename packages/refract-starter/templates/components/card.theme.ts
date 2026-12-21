// A card: `<article class="st-card"><header class="st-card-header">…</header><div class="st-card-body">…</div><footer class="st-card-footer">…</footer></article>`.
import type { RawThemeInclude } from "@theme-registry/refract";

export default {
  components: {
    card: {
      parts: {
        root: { element: "article", use: ["borders.mixins.hairline"], apply: "bg-raised text-text rounded-lg shadow-sm" },
        header: { element: "header", apply: "py-md px-lg font-semibold" },
        body: { apply: "py-md px-lg" },
        footer: { element: "footer", apply: "py-md px-lg text-muted" },
      },
    },
  },
} satisfies RawThemeInclude;
