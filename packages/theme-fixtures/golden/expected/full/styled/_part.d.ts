import type { ReactElement } from "react";
import type { ComponentPropsWithRef, ElementType } from "react";
import type { IStyledComponent } from "styled-components";

/** The theme's global styles, a component with no props: render it once, at the root. */
export declare const GlobalStyle: () => ReactElement | null;

/** The props of a part's element, with the part's own: its axes, `overrides` and, on a component's root, `instance`. */
export type PartComponent<Tag, Props extends object> = IStyledComponent<"web", Omit<Tag extends ElementType ? ComponentPropsWithRef<Tag> : ComponentPropsWithRef<"div">, keyof Props> & Props>;
/** What a part helper takes as axes. */
export type Axes<Helper extends (...given: never[]) => unknown> = Omit<NonNullable<Parameters<Helper>[0]>, "className">;
/** The CSS properties of the utility families the theme lists, as the part helper takes them. */
export type Overrides<Helper extends (...given: never[]) => unknown> = Omit<NonNullable<Parameters<Helper>[1]>, "instance"> extends infer Given ? ([keyof Given] extends [never] ? Record<string, never> : Given) : never;
