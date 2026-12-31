import styled, { ThemeProvider } from "styled-components";
import { theme } from "../generated/sc/theme";
import { GlobalStyle } from "../generated/sc/global";
import { recipes, componentsButtonRoot, componentsButtonLoud, typographyTextLabel } from "../generated/sc/recipes";
import { media } from "../generated/sc/media";
import { scheme } from "../generated/sc/scheme";
import { Card } from "./Card";
import { Tools } from "./Tools";

const Button = styled.button`${componentsButtonRoot}`;
const Loud = styled.button`
  ${componentsButtonLoud};
  ${typographyTextLabel}
`;
const Soft = styled.button`${recipes.components.pill.soft}`;
const Box = styled.div`
  color: ${theme.colors.brand};
  padding: ${theme.layout.spacingSm} ${({ theme }) => theme.layout.spacingMd};
  border-color: ${theme.lighten(theme.colors.ink, 10)};
  background: ${(p) => p.theme.alpha(p.theme.colors.brand, 50)};
  ${media.md.min`padding: 4px;`}
  ${media.lg.max`margin: 0;`}
  ${media.sm.exact`margin: 2px;`}
  ${theme.media.between("sm", "lg")`margin: 1px;`}
  ${media.max("sm")`border-width: 2px;`}
  ${(p) => p.theme.media.md.min`outline-width: 3px;`}
  ${scheme.dark`color: white;`}
`;
const weight: number = theme.typography.fontWeightBold;
const size = theme.typography.fontSize;

export const App = () => (
  <ThemeProvider theme={theme}>
    <GlobalStyle />
    <Button>one</Button>
    <Loud>two</Loud>
    <Soft>three</Soft>
    <Box data-weight={weight} data-size={size} />
    <Card />
    <Tools />
  </ThemeProvider>
);
