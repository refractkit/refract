import postcss from "postcss";
import { expect } from "vitest";

export interface CanonOptions {
  /** Keep only lines whose first `@layer` block is this name or starts with it + "." (e.g. "refract.tokens"). */
  layer?: string;
  /** Keep the layer statement line (default true). */
  statement?: boolean;
  /** Also fold what stylis re-serialises: spaces around "," and ">", chained :not(). */
  stylis?: boolean;
}

interface Line {
  text: string;
  layer: string | null;
  statement: boolean;
}

const unquoteAttr = (s: string) => s.replace(/(\[[\w-]+[~|^$*]?=)(["'])(-?[A-Za-z_][\w-]*)\2/g, "$1$3");

function normaliser(stylis: boolean) {
  const fold = (s: string) =>
    stylis ? s.replace(/\s*,\s*/g, ",").replace(/\s*>\s*/g, ">").replace(/\)\):where\(:not\(/g, ",") : s;
  const ws = (s: string) => fold(s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ").trim());
  const splitTop = (s: string): string[] => {
    const out: string[] = [];
    let d = 0;
    let cur = "";
    for (const ch of s) {
      if ("([".includes(ch)) d++;
      if (")]".includes(ch)) d--;
      if (ch === "," && d === 0) {
        out.push(cur);
        cur = "";
      } else cur += ch;
    }
    out.push(cur);
    return out.map((x) => x.trim());
  };
  const sel = (s: string) => unquoteAttr(splitTop(ws(s)).join(stylis ? "," : ", "));
  return { ws, sel };
}

/**
 * The canonical form of a stylesheet: one string per layer statement, body-less at-rule, declaration and empty
 * block, in document order. Comments, whitespace, selector-list spacing and plain-identifier attribute quotes are
 * normalised; values and at-rule params are compared as strings.
 */
export function canonCss(css: string, options: CanonOptions = {}): string[] {
  const { ws, sel } = normaliser(!!options.stylis);
  const root = postcss.parse(css);
  const lines: Line[] = [];
  let seenStatement = false;
  const firstReal = root.nodes.find((n) => n.type !== "comment");

  const layerOf = (atChain: postcss.AtRule[]): string | null => {
    const l = atChain.find((a) => a.name === "layer");
    return l ? ws(l.params) : null;
  };
  const chainText = (atChain: postcss.AtRule[]) => atChain.map((a) => `@${a.name} ${ws(a.params)}`).join(" > ");

  const walk = (nodes: postcss.ChildNode[], atChain: postcss.AtRule[], rules: postcss.Rule[]) => {
    for (const node of nodes) {
      if (node.type === "atrule") {
        if (!node.nodes) {
          if (node.name === "layer") {
            const names = ws(node.params).split(",").map((x) => x.trim()).join(", ");
            const ok = node === firstReal && node.parent?.type === "root" && !seenStatement;
            seenStatement = true;
            lines.push({ text: `@layer! ${ok ? "" : "MISPLACED "}${names}`, layer: null, statement: true });
          } else {
            lines.push({ text: `@${node.name} ${ws(node.params)}`.trimEnd(), layer: layerOf(atChain), statement: false });
          }
        } else {
          const chain = [...atChain, node];
          if (!node.nodes.some((n) => n.type !== "comment")) {
            lines.push({
              text: `${chainText(chain)} | ${rules.map((r) => sel(r.selector)).join(" >> ")} | {}`,
              layer: layerOf(chain),
              statement: false,
            });
          } else walk(node.nodes, chain, rules);
        }
      } else if (node.type === "rule") {
        const rs = [...rules, node];
        if (!node.nodes.some((n) => n.type !== "comment")) {
          lines.push({
            text: `${chainText(atChain)} | ${rs.map((r) => sel(r.selector)).join(" >> ")} | {}`,
            layer: layerOf(atChain),
            statement: false,
          });
        } else walk(node.nodes, atChain, rs);
      } else if (node.type === "decl") {
        lines.push({
          text: `${chainText(atChain)} | ${rules.map((r) => sel(r.selector)).join(" >> ")} | ${node.prop}: ${ws(node.value)}${node.important ? " !important" : ""}`,
          layer: layerOf(atChain),
          statement: false,
        });
      }
    }
  };
  walk(root.nodes, [], []);

  const { layer } = options;
  const keepStatement = options.statement !== false;
  return lines
    .filter((l) => {
      if (l.statement) return keepStatement;
      if (layer === undefined) return true;
      return l.layer !== null && (l.layer === layer || l.layer.startsWith(layer + "."));
    })
    .map((l) => l.text);
}

/** Asserts that two stylesheets have the same canonical lines; a failure names the changed lines, then vitest's diff. */
export function expectCssEqual(actual: string, expected: string, options?: CanonOptions): void {
  const a = canonCss(actual, options);
  const e = canonCss(expected, options);
  const note = (label: string, from: string[], other: string[]) =>
    from.filter((l) => !other.includes(l)).slice(0, 20).map((l) => `\n  ${label} ${l}`).join("");
  const message = a.join("\n") === e.join("\n") ? "" : `CSS differs:${note("-", e, a)}${note("+", a, e)}`;
  expect(a.join("\n"), message).toEqual(e.join("\n"));
}
