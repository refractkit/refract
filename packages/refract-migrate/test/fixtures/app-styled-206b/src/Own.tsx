// the app's own `theme`: none of 0.1's
import styled from "styled-components";
import { theme } from "./own";

export const F = styled.div`
  color: ${theme.colors.accentText};
`;
