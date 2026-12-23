// A card: `<article class="<prefix>-card"><header class="<prefix>-card-header">…</header><div class="<prefix>-card-body">…</div><footer class="<prefix>-card-footer">…</footer></article>`.
// `<prefix>` is your config's prefix (the app `acme-web` gets `acme`, so `acme-card`); `refract check --list=variables` and the manifest list every printed name.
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
