import { extendTheme } from "@theme-registry/refract";
import parent from "./parent.ts";

// 0.1's child: the patches are merged over the parent, a null removes
export default extendTheme(parent, { colors: { promo: null }, components: { recipes: { button: { root: { variants: { sm: null }, states: [{ state: "aria-busy", css: { opacity: "0.7" } }] } } } } });
