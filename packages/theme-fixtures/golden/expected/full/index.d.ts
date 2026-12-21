import type { ModeValues, Trigger } from "./_runtime.js";

export interface ThemeData {
  readonly name: string;
  readonly prefix: "df";
  readonly strategy: "composed" | "atomic";
  readonly root: ":root" | ":host";
  readonly layers: readonly string[];
}
export declare const theme: ThemeData;

export type ScopeName = "blue";
export type Attributes = { readonly [attribute: `data-${string}`]: string };

/** The one markup helper: a brand name, or an object of `brand` and registry modes (ADR 0005 decision 4, Q345). */
export type ScopeInput = ScopeName | ({ readonly brand?: ScopeName | undefined } & ModeValues);
export declare const scope: (input?: ScopeInput) => Attributes;
export declare const elements: {};
export declare const portalHost: (options?: { scope?: ScopeName | undefined; modes?: ModeValues | undefined }) => Attributes;
export declare const portalProps: (trigger: Trigger | null) => Attributes;
export { apply, createHelpers, selector, toAttrs, toHtml } from "./_runtime.js";
