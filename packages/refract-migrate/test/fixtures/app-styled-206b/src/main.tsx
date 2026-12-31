import { ThemeProvider } from "styled-components";
import { theme } from "../generated/sc/theme";
import { GlobalStyle } from "../generated/sc/global";
import { Nav } from "./Nav";
import { Params } from "./Params";
import { Plain } from "./Plain";

export const App = () => (
  <ThemeProvider theme={theme}>
    <GlobalStyle />
    <Nav />
    <Params />
    <Plain />
  </ThemeProvider>
);
