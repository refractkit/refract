// The layer-order statement every component block and GlobalStyle starts with, the same text as theme.css's. No directive and no import.
export const LAYERS = `@layer refract.tokens, refract.reset, refract.globals.rules, refract.globals.scopes, refract.globals.scopes.d1,
       refract.base.parts.structures, refract.base.parts, refract.base.instances, refract.base.scopes,
       refract.base.scopes.d1, refract.base.utilities, refract.interactive.parts, refract.interactive.instances,
       refract.interactive.scopes, refract.interactive.scopes.d1, refract.interactive.utilities, refract.selected.parts,
       refract.selected.instances, refract.selected.scopes, refract.selected.scopes.d1, refract.selected.utilities,
       refract.invalid-disabled.parts, refract.invalid-disabled.instances, refract.invalid-disabled.scopes,
       refract.invalid-disabled.scopes.d1, refract.invalid-disabled.utilities, refract.scopes, refract.scopes.runtime,
       refract.scopes.d1, refract.env.floor, refract.env.globals, refract.env.parts, refract.env.instances,
       refract.env.utilities;`;
