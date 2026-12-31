import styled from "styled-components";
import media from "../generated/sc-js/media";
import { theme } from "../generated/sc-js/theme";

const Root = styled.p`
  color: ${theme.colors.danger};
  margin: ${(p) => p.theme.layout.spacingXs};
  ${media.lg.min`margin: 8px;`}
`;

const Tag = styled.i.attrs((p) => ({ title: p.theme.layout.spacingXs }))``;

export const Plain = () => (
  <Root data-ink={theme.colors.ink}>
    <Tag>plain</Tag>
  </Root>
);
