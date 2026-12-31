import { useContext } from "react";
import styled, { ThemeContext, ThemeConsumer } from "styled-components";
import { theme as appTheme } from "../generated/sc/theme";
import defaultMedia from "../generated/sc/media";
import { classNames } from "../generated/sc/recipes";

const { colors, layout } = appTheme;
const Row = styled.div<{ $on?: boolean }>`
  padding: ${({ theme: { layout: space } }) => space.spacingSm};
  margin: ${({ theme: t }) => t.layout.spacingMd};
  color: ${appTheme.lighten(appTheme.colors.ink, 20)};
  opacity: ${({ theme }) => (theme.typography.fontWeightBold > 500 ? 1 : 0.5)};
  z-index: ${({ theme }) => 500 < theme.typography.fontWeightBold && 2};
  line-height: ${appTheme.typography.lineHeight * 1.2};
  ${defaultMedia.md.min`gap: 4px;`}
  border-color: ${colors.ink};
  width: calc(100% - ${layout.spacingXs});
`;

const Ctx = () => {
  const ctx = useContext(ThemeContext);
  return <i style={{ color: ctx?.colors.accent }}>ctx</i>;
};

export const Params = () => (
  <Row className={classNames.components.card.title}>
    <Ctx />
    <ThemeConsumer>{(theme) => <b style={{ color: theme?.colors.danger }}>consumer</b>}</ThemeConsumer>
  </Row>
);
