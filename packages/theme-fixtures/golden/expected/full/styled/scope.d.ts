import type { ComponentPropsWithRef, ElementType, ReactElement } from "react";
import type { ScopeInput } from "../index.js";

/** A component that renders a `div`, or the element or component given as `as`, and takes its props. */
export type AsComponent<Own> = {
  <As extends ElementType = "div">(props: Own & { as?: As | undefined } & Omit<ComponentPropsWithRef<As>, keyof Own | "as">): ReactElement | null;
  displayName?: string | undefined;
};
export type ScopeProps = { value: ScopeInput };

/** An element with the attributes and class `scope(value)` gives: a brand, modes or both. An island's styles are not in it: render the island's own component too. */
export declare const Scope: AsComponent<ScopeProps>;
