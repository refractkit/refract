// The published `@refractkit/scss` on its own (the suite is shared with the other adapters that bundle the printing code). `sass` is an optional peer: installing the package needs none.
import { packedSuite } from "@theme-registry/theme-fixtures/packed";

packedSuite({
  folder: "refract-scss",
  name: "@refractkit/scss",
  entries: { ".": ["default", "scss", "scssAdapter"] },
  optionalPeers: ["sass"],
});
