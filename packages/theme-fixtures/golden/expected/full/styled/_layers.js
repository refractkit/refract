// The layer-order statement (ADR 0007 decision 6), one constant: ADR 0010 decision 3 starts every component block and every
// GlobalStyle block with it, and the island modules and the app's own blocks import it. Verbatim from theme.css.
// No directive and no import: the server-safe index re-exports it, and components.js and scopes/*.js import it from here
// (not from the index, which re-exports components.js: that would be an import cycle evaluated at the top level).
export const LAYERS = `@layer refract.tokens, refract.reset, refract.globals.rules, refract.base.parts,
       refract.interactive.parts, refract.selected.parts, refract.invalid-disabled.parts,
       refract.scopes.d1, refract.env.parts;`;
