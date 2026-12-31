// A theme whose components use every condition an adapter writes on a nested selector: axes of every kind, states, widths, containers, relations, a component inside itself, a fix three parts share. The part printers' tests share it.
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export const RICH: R = {
  format: 2,
  breakpoints: { md: "768px" },
  containers: { panel: { sizes: { sm: "280px" } } },
  modes: { tone: ["neutral", "danger"] },
  states: { hover: [{ data: "hovered" }], engaged: [{ state: "hover" }, { state: "focusVisible" }] },
  colors: { ink: { base: "#111111", modes: { tone: { danger: "#aa0000" } } } },
  components: {
    button: {
      axes: { kind: { red: { css: { color: "red" } }, "2xl": { css: { padding: 4 } }, null: { css: { padding: 5 } }, $default: "red" }, isOpen: { true: { css: { zIndex: 3 } } }, "2d": { a: { css: { order: 1 } }, b: { css: { order: 2 } } } },
      parts: {
        root: {
          css: { color: { ref: "colors.ink" }, background: "hsl(from red h s l / 0.5)", fontFamily: '"A #{b}", serif' },
          states: { hover: { css: { opacity: 0.9 } }, engaged: { css: { opacity: 0.8 } }, disabled: { css: { opacity: 0.4 } } },
          at: { md: { css: { padding: 9 } } },
          when: [
            { if: { axis: { kind: "red", isOpen: "true" }, state: "hover" }, css: { top: 1 } },
            { if: { axis: { kind: "2xl" }, at: "md" }, css: { top: 2 } },
            { if: { container: { panel: "sm" }, state: "engaged" }, css: { top: 3 } },
            { if: { env: "reduced-motion" }, css: { top: 4 } },
          ],
        },
        icon: { css: { width: 10 }, when: [{ if: { within: { part: "root", state: "hover" } }, css: { left: 1 } }, { if: { within: { part: "root", axis: { kind: "red" } } }, css: { left: 2 } }] },
        bare: {},
      },
    },
    // an axis on a child, an axis the root doesn't read, a component inside itself, a fix three parts share
    card: {
      nests: true,
      axes: { size: { $part: "body", s: { css: { width: 1 } }, l: { css: { width: 2 } } } },
      parts: {
        root: { css: { background: "red", border: "none" }, states: { focusVisible: { css: { outline: "none", boxShadow: "0 0 0 2px red" } } }, at: { md: { css: { padding: 1 }, states: { disabled: { css: { padding: 2 } } } } } },
        body: { css: { background: "blue" }, when: [{ if: { within: { part: "root", state: "hover" } }, css: { left: 1 } }] },
        foot: { css: { background: "blue" } },
      },
    },
    "2col": { parts: { root: { css: { columns: 2 } } } },
  },
};
