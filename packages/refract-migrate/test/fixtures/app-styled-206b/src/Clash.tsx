// names the module's own are taken, calls with no line, and 0.1's colour functions from the package
import styled from "styled-components";
import { theme } from "../generated/sc/theme";
import { componentsCardRoot } from "../generated/sc/recipes";
import { lighten } from "@theme-registry/refract/color-math";

const vars = 1;
const media = 2;
export const C = styled.div`
  color: ${theme.colors.accentText};
  ${theme.media.md.min`top: 0;`}
  ${theme.media.between("sm", "xl")`top: 1px;`}
`;
export const D = styled.div(componentsCardRoot);
export const e = [vars, media, lighten("#336699", 10)];
