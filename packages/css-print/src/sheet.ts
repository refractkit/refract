// Which sheet an instance prints (ADR 0003 decision 7): the page's (`:root`), a theme that is its own root in a shadow root (`:host`), or the theme's sheet for shadow roots of its own page, where nothing stands on a root ("none": the
// page's variables and toggles reach in by inheritance). And the prefix of its variables and mode attributes, when the instance has its own; the classes stay the theme's, so the class helpers fit both sheets.
import type { Core, PrintContext } from "@refractkit/core/adapter";

export type SheetRoot = ":root" | ":host" | "none";
/** The core an instance prints with: its root, and the names of its variables, toggles and mode attributes. */
export type SheetCore = Core & { readonly root?: SheetRoot };

export const rootOf = (core: object): SheetRoot => (core as { root?: SheetRoot }).root ?? ":root";

/** `core` for this instance. The one the build gives is returned as it is for the page's sheet. */
export function sheetCore(core: Core, ctx: Pick<PrintContext, "options" | "prefix" | "root">): SheetCore {
  const { shadow, prefix: own } = ctx.options as { shadow?: string; prefix?: string };
  const root: SheetRoot = shadow === "inherit" ? "none" : shadow === "isolated" || ctx.root === ":host" ? ":host" : ":root";
  const sheet: SheetCore = root === ":root" ? core : { ...core, root };
  if (own === undefined || own === ctx.prefix) return sheet;
  // another prefix than the theme's is asked for on purpose (a parent theme's, or none for a Sass name)
  const renamed = <O extends { prefix?: string }>(o: O | undefined): O | undefined => (o?.prefix === ctx.prefix ? { ...o, prefix: own } : o);
  return {
    ...sheet,
    variableName: (path, o) => core.variableName(path, renamed(o)),
    toggleName: (mode, value, o) => core.toggleName(mode, value, renamed(o)),
    padName: (mode, index, o) => core.padName(mode, index, renamed(o)),
    modeAttributeName: (mode, o) => core.modeAttributeName(mode, renamed(o)),
    componentVarName: (component, name, o) => core.componentVarName(component, name, renamed(o)),
    mixinVarName: (mixin, name, o) => core.mixinVarName(mixin, name, renamed(o)),
    partVarName: (component, part, property, o) => core.partVarName(component, part, property, renamed(o)),
  };
}

/** The root's own selector: `undefined` in a sheet with no root. */
export const rootSelector = (core: object): string | undefined => (rootOf(core) === "none" ? undefined : rootOf(core));
/** A condition on the root itself (`:not(:where([data-df-theme]))`): `undefined` in a sheet with no root. */
export const onRoot = (core: object, condition: string): string | undefined => ({ ":root": `:root${condition}`, ":host": `:host(${condition})`, none: undefined })[rootOf(core)];
/** The elements that carry an attribute (or a brand's own selector): in the page any element, the root too; below a shadow host the host is named on its own. At (0,1,0) each. */
export const carriers = (core: object, selector: string): string[] => (rootOf(core) === ":host" ? [`:host(:where(${selector}))`, selector] : [selector]);
