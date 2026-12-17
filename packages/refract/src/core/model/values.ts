// Type guards for `TypedValue`: its open last member keeps TypeScript from narrowing on `kind`, so adapters narrow with these.
import type { TypedValue } from "./types.js";

export const isLength = (v: TypedValue): v is Extract<TypedValue, { kind: "length" }> => v.kind === "length";
export const isNumber = (v: TypedValue): v is Extract<TypedValue, { kind: "number" }> => v.kind === "number";
export const isColor = (v: TypedValue): v is Extract<TypedValue, { kind: "color" }> => v.kind === "color";
export const isString = (v: TypedValue): v is Extract<TypedValue, { kind: "string" }> => v.kind === "string";
