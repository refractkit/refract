// every usage here has no 0.2 line
import styled from "styled-components";
import { theme } from "../generated/sc/theme";
import { colorsSolidBrand } from "../generated/sc/recipes";
import { setL } from "../generated/sc/color-math";
import { media } from "../generated/sc/media";

declare module "styled-components" {
  export interface DefaultTheme {
    colors: Record<string, string>;
  }
}

export const A = styled.div`
  ${colorsSolidBrand};
  background: ${(p) => p.theme.modes.dark.colors.brand};
  color: ${theme.colors.brandLighter};
  ${media.min("md", { orientation: "portrait" })`margin: 0;`}
`;
export const pick = (name: string) => theme.colors[name];
export const dim = setL("#336699", 40);
export const { colors } = theme;
