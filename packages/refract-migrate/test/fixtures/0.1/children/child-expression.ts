import { extendTheme } from "@theme-registry/refract";

const local = { colors: { ink: "#111111" } };
export default extendTheme({ ...local }, { colors: { ink: "#222222" } });
