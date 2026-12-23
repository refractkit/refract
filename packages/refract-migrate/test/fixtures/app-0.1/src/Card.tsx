import { theme } from "./runtime";
import "../generated/css/variables.css";
import "../generated/css/styles.css";
import "../generated/sub/colors.variables.css";
import tokens from "../generated/json/theme.json";
const { getClass, classes } = theme;
const { classes: cls2 } = theme;
export function Card({ kind }: { kind: "primary" | "secondary" }) {
  const a = theme.getClass("components", "buttons", kind);
  const b = getClass("components", "dropdownMenu", "item");
  const c = classes.components.buttons.primary;
  const d = theme["classes"].colors.solid.brand;
  const e = theme?.classes?.components;
  const q = theme.media.min("md");
  const q2 = theme.media.between("sm", "lg");
  return (
    <div className="dt-components-buttons-primary dt-colors-solid-brand dt-layout-container dt-peer" data-theme="dark" style={{ color: "var(--dt-colors-brand)" }}>
      <span className={`dt-utilities-padding-md dt-utilities-md-padding-sm dt-utilities-hover-margin-sm dt-utilities-peer-focus-padding-md dt-utilities-background-brand-dark dt-utilities-text-ink dt-utilities-nope-zz`} />
      <i className={"dt-utilities-" + "padding-" + kind} />
      <b className={`dt-utilities-margin-${kind}`} />
    </div>
  );
}
