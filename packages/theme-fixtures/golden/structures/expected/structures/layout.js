import { makePart } from "../_runtime.js";

const columnsRow = /*#__PURE__*/ makePart({
  component: "layout", part: "columns.row", anchor: "st-row", className: "st-row", axes: {}, modes: {},
  attributes: [],
});
const columnsCol = /*#__PURE__*/ makePart({
  component: "layout", part: "columns.col", anchor: "st-col", className: "st-col", axes: {
    span: { attribute: "data-st-col-span", values: ["1", "2", "3", "4"], default: null, responsive: { sm: "data-st-col-span-sm", md: "data-st-col-span-md", lg: "data-st-col-span-lg" } },
    offset: { attribute: "data-st-col-offset", values: ["0", "1", "2", "3"], default: null, responsive: { sm: "data-st-col-offset-sm", md: "data-st-col-offset-md", lg: "data-st-col-offset-lg" } },
  }, modes: {},
  attributes: ["data-st-col-span", "data-st-col-offset", "data-st-col-span-sm", "data-st-col-offset-sm", "data-st-col-span-md", "data-st-col-offset-md", "data-st-col-span-lg", "data-st-col-offset-lg"],
});
const gridsCards = /*#__PURE__*/ makePart({
  component: "layout", part: "grids.cards", anchor: "st-grid-cards", className: "st-grid-cards", axes: {}, modes: {},
  attributes: [],
});
const stacksColumn = /*#__PURE__*/ makePart({
  component: "layout", part: "stacks.column", anchor: "st-stack-column", className: "st-stack-column", axes: {}, modes: {},
  attributes: [],
});
const stacksBar = /*#__PURE__*/ makePart({
  component: "layout", part: "stacks.bar", anchor: "st-stack-bar", className: "st-stack-bar", axes: {}, modes: {},
  attributes: [],
});
const stacksChip = /*#__PURE__*/ makePart({
  component: "layout", part: "stacks.chip", anchor: "st-stack-chip", className: "st-stack-chip", axes: {}, modes: {},
  attributes: [],
});
const container = /*#__PURE__*/ makePart({
  component: "layout", part: "container", anchor: "st-container", className: "st-container", axes: { variant: { attribute: "data-st-container-variant", values: ["wide"], default: null } }, modes: {},
  attributes: ["data-st-container-variant"],
});

export default {
  columns: {
    row: columnsRow,
    col: columnsCol,
  },
  grids: {
    cards: gridsCards,
  },
  stacks: {
    column: stacksColumn,
    bar: stacksBar,
    chip: stacksChip,
  },
  container,
};
