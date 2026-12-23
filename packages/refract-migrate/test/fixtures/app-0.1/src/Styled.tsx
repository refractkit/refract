import styled, { ThemeProvider, useTheme } from "styled-components";
import { theme } from "../generated/sc/theme";
import { GlobalStyle } from "../generated/sc/global";
import { recipes, componentsButtonsPrimary, colorsSolidBrand } from "../generated/sc/recipes";
import * as R from "../generated/sc/recipes";
import { media } from "../generated/sc/media";
import { scheme } from "../generated/sc/scheme";
const A = styled.button`${componentsButtonsPrimary}`;
const B = styled.button`${recipes.components.buttons.secondary}`;
const C = styled.div`${R.componentsDropdownMenuItem}`;
const D = styled.div`
  ${colorsSolidBrand};
  color: ${({ theme }) => theme.colors.brand};
  ${media.md.min`padding: 4px;`}
  ${scheme.dark`color: white;`}
  ${(p) => p.theme.media.lg.max`margin: 0;`}
  background: ${(p) => p.theme.modes.dark.colors.brand};
`;
export const App = () => { const t = useTheme(); return <ThemeProvider theme={theme}><GlobalStyle /><A /><B /><C /><D /></ThemeProvider>; };
