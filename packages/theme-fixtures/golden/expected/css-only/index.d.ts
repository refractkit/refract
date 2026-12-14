import type { ModeProps } from "./components/button.js";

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

export declare const modes: (props?: ModeProps) => Attributes;
export declare const scope: (name: ScopeName) => Attributes;
export declare const elements: {};
export declare const portalHost: (options?: { scope?: ScopeName; modes?: ModeProps }) => Attributes;
export declare const portalProps: (trigger: Element | null) => Attributes;
