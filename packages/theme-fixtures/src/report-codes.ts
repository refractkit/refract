// The message codes a package's sources report, read from their syntax tree: what a package's test holds against the codes it declares.
// A report is `ctx.report({ code })`, an object literal with `code` and `level` (a message pushed to a list), or a call to a helper the test names, whose first argument is the code.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

export interface ReportSite {
  code: string;
  /** The level the source writes there; absent when the report leaves it to the declaration. */
  level?: string;
  /** `<file>:<line>` */
  at: string;
}
export interface ScannedReports {
  sites: ReportSite[];
  /** Reports whose code is built from parts, or can't be read: each is a fault. */
  built: string[];
  /** Every string literal of the form `<area>.<name>`, however it is used. */
  literals: string[];
}

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".ts") && !p.endsWith(".d.ts") ? [p] : [];
  });

/** Whether a name is a parameter of a function around the node: a helper passing its caller's code on (the caller is read at its own call). */
const isParameter = (node: ts.Node, name: string): boolean => {
  for (let n: ts.Node | undefined = node.parent; n !== undefined; n = n.parent)
    if (ts.isFunctionLike(n) && n.parameters.some((p) => ts.isIdentifier(p.name) && p.name.text === name)) return true;
  return false;
};

const property = (o: ts.ObjectLiteralExpression, name: string): ts.Expression | undefined => {
  for (const p of o.properties) {
    if (ts.isPropertyAssignment(p) && p.name.getText() === name) return p.initializer;
    if (ts.isShorthandPropertyAssignment(p) && p.name.text === name) return p.name;
  }
  return undefined;
};

/**
 * @param helpers the package's functions that take the code as their first argument, each with the level it reports. With none, a code passed in from elsewhere is a fault; with some, their
 * bodies may pass their caller's code on, the callers being read at their own calls.
 */
export function scanReports(srcDir: string, area: string, helpers: Readonly<Record<string, string>> = {}): ScannedReports {
  const forwards = Object.keys(helpers).length > 0;
  const out: ScannedReports = { sites: [], built: [], literals: [] };
  const whole = new RegExp(`^${area}\\.[a-z0-9]+(-[a-z0-9]+)*$`);
  const start = new RegExp(`^${area}\\.[a-z0-9-]*$`);
  for (const file of files(srcDir)) {
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    const at = (n: ts.Node): string => `${relative(srcDir, file)}:${source.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
    const read = (e: ts.Expression, level: string | undefined): void => {
      if (ts.isStringLiteralLike(e)) out.sites.push({ code: e.text, ...(level !== undefined && { level }), at: at(e) });
      else if (ts.isConditionalExpression(e)) {
        read(e.whenTrue, level);
        read(e.whenFalse, level);
      } else if (!(forwards && ((ts.isIdentifier(e) && isParameter(e, e.text)) || (ts.isPropertyAccessExpression(e) && e.name.text === "code")))) out.built.push(`${at(e)} ${e.getText()}`);
    };
    const levelsOf = (e: ts.Expression): (string | undefined)[] => (ts.isAsExpression(e) ? levelsOf(e.expression) : ts.isStringLiteralLike(e) ? [e.text] : ts.isConditionalExpression(e) ? [...levelsOf(e.whenTrue), ...levelsOf(e.whenFalse)] : [undefined]);
    /** A spread, or a level that is no literal, hides what the report says: a fault (a helper's own body passes its caller's level on). */
    const hidden = (o: ts.ObjectLiteralExpression, level: ts.Expression | undefined): void => {
      if (forwards) return;
      if (o.properties.some(ts.isSpreadAssignment)) out.built.push(`${at(o)} a spread in a report`);
      if (level !== undefined && levelsOf(level).includes(undefined)) out.built.push(`${at(o)} level ${level.getText()}`);
    };
    const visit = (n: ts.Node): void => {
      if (ts.isStringLiteralLike(n) && whole.test(n.text)) out.literals.push(n.text);
      if (ts.isTemplateExpression(n) && start.test(n.head.text)) out.built.push(`${at(n)} ${n.getText()}`);
      if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken && ts.isStringLiteralLike(n.left) && start.test(n.left.text)) out.built.push(`${at(n)} ${n.getText()}`);
      if (ts.isCallExpression(n)) {
        const callee = n.expression;
        const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : "";
        const first = n.arguments[0];
        if (name === "report" && first !== undefined) {
          // an object literal is read below; a bare `report(…)` with another argument is a local helper
          if (ts.isPropertyAccessExpression(callee) && !ts.isObjectLiteralExpression(first)) out.built.push(`${at(n)} ${n.getText()}`);
          if (ts.isObjectLiteralExpression(first)) {
            const code = property(first, "code");
            if (code === undefined) out.built.push(`${at(n)} a report with no code`);
            else {
              const level = property(first, "level");
              hidden(first, level);
              for (const l of level === undefined ? [undefined] : levelsOf(level)) read(code, l);
            }
          }
        } else if (ts.isIdentifier(callee) && Object.prototype.hasOwnProperty.call(helpers, name) && first !== undefined) read(first, helpers[name]);
      }
      if (ts.isObjectLiteralExpression(n) && !(ts.isCallExpression(n.parent) && /(^|\.)report$/.test(n.parent.expression.getText()))) {
        const code = property(n, "code");
        const level = property(n, "level");
        // one site per level the source can give it (`applied ? "note" : "warning"` is two)
        if (code !== undefined && level !== undefined) for (const l of levelsOf(level)) read(code, l);
      }
      ts.forEachChild(n, visit);
    };
    visit(source);
  }
  return out;
}
