// a barrel of a barrel, a namespace of one, values made from the theme in another, and an alias
import styled from "styled-components";
import * as S from "./styles/again";
import { ink, palette } from "./styles/derived";
import { theme as aliased } from "@/styles";
import { media as gone } from "@app/nowhere";

export const A = styled.div`
  color: ${S.theme.colors.danger};
  ${S.colorScheme.dark`top: 0;`}
  ${S.componentsCardTitle}
`;
export const b = [ink, palette.ink, aliased.colors.accentText, gone.md.min];
