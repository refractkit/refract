// Import this once to type `props.theme` as `providerTheme`: `import type {} from "refract/styled/default-theme"`.
// A tsconfig whose `include` matches this folder (Next's default does) types it with no import. An app with two themes lists their folders in `exclude` and imports the one it wants.
import type { ProviderTheme } from "./tokens.js";

declare module "styled-components" {
  export interface DefaultTheme extends ProviderTheme {}
}
