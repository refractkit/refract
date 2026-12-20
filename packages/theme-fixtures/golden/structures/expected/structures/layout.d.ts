import type { PartProps, StructureHelper, Responsive } from "../_runtime.js";

/** A number as the value: data-driven numbers need a cast (`n as LayoutColumnsColSpan`), a literal is checked. */
export type LayoutColumnsColSpan = "1" | 1 | "2" | 2 | "3" | 3 | "4" | 4;
/** A number as the value: data-driven numbers need a cast (`n as LayoutColumnsColOffset`), a literal is checked. */
export type LayoutColumnsColOffset = "0" | 0 | "1" | 1 | "2" | 2 | "3" | 3;
export interface LayoutColumnsColProps extends PartProps {
  span?: Responsive<LayoutColumnsColSpan, "sm" | "md" | "lg"> | undefined;
  offset?: Responsive<LayoutColumnsColOffset, "sm" | "md" | "lg"> | undefined;
}
export type LayoutContainerVariant = "wide";
export interface LayoutContainerProps extends PartProps {
  variant?: LayoutContainerVariant | undefined;
}
declare const layout: {
  readonly columns: {
    readonly row: StructureHelper<PartProps>;
    readonly col: StructureHelper<LayoutColumnsColProps>;
  };
  readonly grids: {
    readonly cards: StructureHelper<PartProps>;
  };
  readonly stacks: {
    readonly column: StructureHelper<PartProps>;
    readonly bar: StructureHelper<PartProps>;
    readonly chip: StructureHelper<PartProps>;
  };
  readonly container: StructureHelper<LayoutContainerProps>;
};
export default layout;
