import "./styles/theme.css";
import "./styles/own.css";
import { acmeTheme } from "./theme";

export const t = acmeTheme.override({ colors: { ink: "#222222" } });
export const tenant = acmeTheme.override(
  { colors: { ink: "#333333" } },
  {
    scope: ".tenant",
  },
);
// a comment that says getClass without a call, and other.override(x), are not call sites
export const none = other.override(handler);
export const cls = "dt-utilities-md-hover-padding-md";
