// The published `@refractkit/styled-components` on its own. styled-components is an optional peer: the adapter prints text, only its output imports it.
import { packedSuite } from "@theme-registry/theme-fixtures/packed";

packedSuite({
  folder: "refract-styled-components",
  name: "@refractkit/styled-components",
  entries: { ".": ["default", "styledComponents", "styledComponentsAdapter"] },
  optionalPeers: ["styled-components"],
});
