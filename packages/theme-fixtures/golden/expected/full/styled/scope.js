// `<Scope value={…}>`: what `scope()` takes, for the subtree. No directive, so a server component renders it.
import { createElement, forwardRef } from "react";
import { scope } from "../index.js";

const scoped = ({ as = "div", value, className, ...props }, ref) => {
  const { className: own, ...attributes } = scope(value);
  return createElement(as, { ...props, ...attributes, className: own && className ? `${own} ${className}` : own || className, ref });
};

/** An element with the attributes and class `scope(value)` gives: a brand, modes or both. An island's styles are not in it: render the island's own component too. */
export const Scope = /*#__PURE__*/ Object.assign(/*#__PURE__*/ forwardRef(scoped), { displayName: "Scope" });
