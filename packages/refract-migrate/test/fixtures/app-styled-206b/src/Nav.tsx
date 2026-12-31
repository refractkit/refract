import styled from "styled-components";
import { theme, componentsCardRoot, componentsButtonPrimary, media, colorScheme, darken, lighten, alpha, gap } from "./styles";

const Bar = styled.nav`
  color: ${theme.colors.accentText};
  border-color: ${darken(theme.colors.accent, 10)};
  outline-color: ${lighten(theme.colors.accent, 10)};
  background: ${alpha(theme.colors.accent, 50)};
  margin: ${gap}px;
  ${media.md.min`padding: 4px;`}
  ${media.md.min.query} {
    padding: 8px;
  }
  ${colorScheme.dark`color: white;`}
  ${colorScheme.light`color: black;`}
`;
const Box = styled.div`${componentsCardRoot} color: ${(p) => p.theme.colors.accentText};`;
const variants = { primary: componentsButtonPrimary };
const Cta = styled.button`${variants.primary}`;

export const fade = (pct: number) => alpha(theme.colors.ink, pct);

export const Nav = () => (
  <Bar data-weight={theme.typography.fontWeightBold}>
    <Box>box</Box>
    <Cta>go</Cta>
  </Bar>
);
