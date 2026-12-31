// The published `@refractkit/css` on its own (the suite is shared with the other adapters that bundle the printing code). The names are what 0.2.3 exports.
import { packedSuite } from "@theme-registry/theme-fixtures/packed";

packedSuite({
  folder: "refract-css",
  name: "@refractkit/css",
  entries: {
    ".": [
      "EXPRESSION", "FLOOR_BASE", "FLOOR_FEATURES", "Fix", "FloorFeature", "PREFIXED", "PrintedSelector", "SelectorOptions", "StrategyContext", "StrategyResult", "StrategyRule",
      "checkLayers", "classMapOf", "css", "cssPropertyName", "default", "derivationData", "derivationsModule", "exprText", "floorOf", "fontsFile", "forcedColorsFixes",
      "layerNames", "layerOf", "layerStatement", "scopeBlock", "selector", "strategyResult", "tokenBlock",
    ],
    "./first-paint": ["FirstPaint", "FirstPaintOptions", "firstPaint"],
  },
});
