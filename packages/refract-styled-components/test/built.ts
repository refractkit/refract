// A theme built with the adapter beside (or without) its family, the adapter supplied under its name as the command line supplies an installed one.
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { scss } from "@refractkit/scss";
import styled from "../src/index.js";

export type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export const THEME: R = {
  format: 2,
  colors: { ink: "#111111" },
  components: { button: { parts: { root: { css: { color: { ref: "colors.ink" } } }, icon: { css: { color: { ref: "colors.ink" } } } } } },
};

export const run = async (adapters: R[], theme: R = THEME, more: R = {}, extra: R = {}, options: R = {}): Promise<R> =>
  (await build(theme as never, { prefix: "df", ...more, adapters } as never, { adapters: { "styled-components": styled, css, scss, ...extra }, ...options } as never)) as R;

/** The text of the component modules, in the order `styled/components` has them. */
export const componentsText = (files: R, dir = "styled", ext = "js"): string =>
  [...new Set([...(files[`${dir}/components.${ext}`] as string).matchAll(/^export (?:\{[^}]*\}|\*) from "\.\/(components\/[\w-]+)\.js"/gm)].map((m) => m[1]!))].map((m) => files[`${dir}/${m}.${ext}`] as string).join("\n");

export const errors = (r: R): R[] => r.messages.filter((m: R) => m.level === "error");
