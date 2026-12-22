// What core does with the font faces once the theme and its children are built (ADR 0002 decision 9, Q1135-Q1137; plan M1.T6.S21): the families a child adds join the theme's list, and every URL is resolved once, with the config's
// `fontsBase` (the deploy root) in front of a root-absolute path, so every adapter and the manifest print the same final URL.
import type { Context } from "../model/types.js";

const resolve = (base: string | undefined, url: string): string => (base === undefined || !url.startsWith("/") || url.startsWith("//") ? url : base.replace(/\/+$/, "") + url);

/** The context with the children's added families (after the theme's, in the children's order) and every face URL final. */
export function withFaces(context: Context, children: readonly { context?: Context }[], base: string | undefined): Context {
  const list = [...context.fontFaces];
  for (const c of children) for (const f of c.context?.fontFaces ?? []) if (!list.some((x) => x.family.toLowerCase() === f.family.toLowerCase())) list.push(f);
  return list.length === 0 ? context : { ...context, fontFaces: list.map((f) => ({ ...f, faces: f.faces.map((x) => ({ ...x, src: x.src.map((s) => ({ ...s, url: resolve(base, s.url) })), ...(x.preload && { preload: { ...x.preload, href: resolve(base, x.preload.href) } }) })) })) };
}
