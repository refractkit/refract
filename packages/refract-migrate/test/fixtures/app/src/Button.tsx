// An app file of a 0.1 project: every call this scan finds is on its own line (the test reads the lines).
import styled from "styled-components";
import { theme, GlobalStyle, componentsButtonRoot } from "./theme";

export const Btn = styled.button`
  ${componentsButtonRoot}
  ${theme.media.md.min`padding: 4px;`}
  ${({ theme }) => theme.scheme.dark`color: white;`}
`;

export function Button(props: { group: string; name: string }) {
  const known = theme.getClass("components", "button", "root");
  const dynamic = theme.getClass(props.group, props.name);
  const colour = theme.getClass("colors", "solid", "brand");
  const map = theme.classes.components.button;
  return <button className={`${known} ${dynamic} ${colour} ${map.root} dt-utilities-padding-md dt-utilities-background-ink dt-utilities-peer-focus-padding-md dt-utilities-padding-md`} />;
}

export const Recipe = styled.div`${theme.recipes.components.button.root}`;
export const App = () => (
  <>
    <GlobalStyle />
    <Button group="a" name="b" />
  </>
);
