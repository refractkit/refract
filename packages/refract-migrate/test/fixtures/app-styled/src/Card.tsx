// no import of 0.1's: the theme comes from the provider
import styled from "styled-components";

const Root = styled.section<{ $on?: boolean }>`
  color: ${({ theme }) => theme.colors.ink};
  border-color: ${(props) => (props.$on ? props.theme.colors.brand : props.theme.colors.brandText)};
  width: calc(100% - ${(p) => p.theme.layout.spacingMd});
`;

export const Card = () => <Root $on>card</Root>;
