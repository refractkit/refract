// The layer-order statement (ADR 0007 decision 6), one constant: ADR 0010 decision 3 starts every component block and every
// GlobalStyle block with it, and the island modules and the app's own blocks import it. Verbatim from theme.css.
// No directive and no import: the server-safe index re-exports it, and components.js and scopes/*.js import it from here
// (not from the index, which re-exports components.js: that would be an import cycle evaluated at the top level).
export const LAYERS = `@layer refract.tokens, refract.reset, refract.globals.rules, refract.globals.scopes, refract.globals.scopes.d1,
       refract.base.parts, refract.base.instances, refract.base.scopes, refract.base.scopes.d1, refract.base.utilities,
       refract.interactive.parts, refract.interactive.instances, refract.interactive.scopes,
       refract.interactive.scopes.d1, refract.interactive.utilities, refract.selected.parts, refract.selected.instances,
       refract.selected.scopes, refract.selected.scopes.d1, refract.selected.utilities, refract.invalid-disabled.parts,
       refract.invalid-disabled.instances, refract.invalid-disabled.scopes, refract.invalid-disabled.scopes.d1,
       refract.invalid-disabled.utilities, refract.scopes, refract.scopes.runtime, refract.scopes.d1, refract.env.floor,
       refract.env.globals, refract.env.parts, refract.env.utilities;`;
