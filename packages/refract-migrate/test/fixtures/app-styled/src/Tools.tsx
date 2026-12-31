import styled, { css, useTheme } from "styled-components";
import * as R from "../generated/sc/recipes";
import { theme as t5 } from "../generated/sc/theme";
import { darken, alpha } from "../generated/sc/color-math";

const Title = styled.h2`${R.componentsCardTitle}`;
const Panel = styled.div`${R.componentsCardRoot}`;
const Menu = styled.div`${R.componentsDropdownMenuItem}`;
const Chip = styled.span`${R.componentsChipRootSizeLg}`;
const Edge = styled.div`
  border-color: ${darken(t5.colors.brand, 20)};
  box-shadow: 0 0 0 2px ${alpha(darken(t5.colors.ink, 5), 25)};
  font-weight: ${t5.typography.fontWeight};
`;
const shade = darken("#336699", 10);
const extra = css`gap: ${t5.layout.spacing};`;

export const Tools = () => {
  const t = useTheme();
  const gap: string = t.layout.spacingSm;
  return (
    <Panel style={{ color: t.colors.brandText, gap, outlineColor: shade }}>
      <Title>Menu's title</Title>
      <Menu data-extra={String(extra.length)} />
      <Chip />
      <Edge data-ink={t5.colors.ink} />
    </Panel>
  );
};
