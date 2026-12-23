import { extendTheme } from "@theme-registry/refract";
import { base as root } from "./base.ts";

export default extendTheme(root, { colors: { ink: "#111111" } }, { colors: { ink: "#222222", muted: "#999999" } }, { colors: { brand: null } });
