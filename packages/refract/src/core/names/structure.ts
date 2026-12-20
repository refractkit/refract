// The name a layout structure is built on (ADR 0005 decision 8); core-internal, so not on the adapter entry.
/** The name a layout structure's anchor and attributes are built on (ADR 0005 decision 8): a column's is its own (`row`, `col`), a stack's or grid's is `stack-<name>`, the container's is `container`. `kind` is the setting (`columns`, `stacks`, `grids`, `container`). */
export const structureName = (kind: string, name?: string): string => (kind === "columns" ? name! : name === undefined ? kind : `${kind.replace(/s$/, "")}-${name}`);
