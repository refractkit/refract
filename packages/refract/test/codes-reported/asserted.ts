// Whether a test asserts that a code is reported, read from its syntax tree: a mention (a title, a comment, a `messages` setting, a negated assertion) proves nothing.
// A string holding the code counts when it is
//  - in a positive `expect(…)`: the value expected (a code as a key of it included), or the value examined;
//  - in the value of a name (`const found = …filter((m) => m.code === "…")`, a helper) that a positive `expect` reads;
//  - a row of a table (`for (const … of [...])`, `it.each([...])`) whose body has a positive `expect`.
// Positive: no `.not`, no `toBe(false)`, `toBeFalsy`, `toBeUndefined`, `toEqual([])`, `toHaveLength(0)` or `toHaveProperty` on the registry, and the examined value is not the registry (`CODES`).
import ts from "typescript";

const hasCode = (text: string, code: string): boolean => new RegExp(`(?<![\\w.-])${code.replace(/\./g, "\\.")}(?![\\w-]|\\.\\w)`).test(text);

interface Assertion {
  subject: ts.Expression;
  expected: readonly ts.Expression[];
}

/** The positive assertion a call is, when it is the matcher end of an `expect(…)` chain. */
function assertionOf(node: ts.Node): Assertion | undefined {
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return undefined;
  const matcher = node.expression.name.text;
  let at: ts.Expression = node.expression.expression;
  while (ts.isPropertyAccessExpression(at)) {
    if (at.name.text === "not") return undefined;
    at = at.expression;
  }
  if (!ts.isCallExpression(at) || !ts.isIdentifier(at.expression) || at.expression.text !== "expect") return undefined;
  const subject = at.arguments[0];
  if (subject === undefined || /\bCODES\b/.test(subject.getText())) return undefined;
  const first = node.arguments[0]?.getText() ?? "";
  if (matcher === "toBeFalsy" || matcher === "toBeUndefined") return undefined;
  if ((matcher === "toBe" && first === "false") || (matcher === "toHaveLength" && first === "0") || (/^to(Strict)?Equal$/.test(matcher) && /^(\[\]|\{\})$/.test(first))) return undefined;
  return { subject, expected: node.arguments };
}

const walk = (node: ts.Node, visit: (n: ts.Node) => void): void => {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
};
const reads = (node: ts.Node, name: string): boolean => {
  let found = false;
  walk(node, (n) => {
    if (ts.isIdentifier(n) && n.text === name && !(ts.isPropertyAccessExpression(n.parent) && n.parent.name === n)) found = true;
  });
  return found;
};

/** A string that only says a level or asks for nothing: a property name outside the expected value (a `messages` setting), or compared with `!==`. */
const inert = (literal: ts.Node): boolean => {
  const p = literal.parent;
  return (ts.isPropertyAssignment(p) && p.name === literal) || (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken);
};

/** Whether the test file's text asserts that `code` is reported. */
export function asserts(text: string, code: string): boolean {
  const source = ts.createSourceFile("test.ts", text, ts.ScriptTarget.Latest, true);
  const assertions: { node: ts.Node; a: Assertion }[] = [];
  const literals: ts.Node[] = [];
  walk(source, (n) => {
    const a = assertionOf(n);
    if (a !== undefined) assertions.push({ node: n, a });
    if ((ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n) || ts.isRegularExpressionLiteral(n)) && hasCode(n.text.replace(/\\(?=[.[\]])/g, ""), code)) literals.push(n);
  });
  const within = (node: ts.Node, outer: ts.Node): boolean => node.pos >= outer.pos && node.end <= outer.end;
  /** Whether an assertion of the block reads the name, or a name whose value reads it (`const w = await warn(…)`). */
  const readLater = (binding: ts.Node, block: ts.Node, seen = new Set<string>()): boolean => {
    const names: string[] = [];
    walk(binding, (x) => void (ts.isIdentifier(x) && !seen.has(x.text) && names.push(x.text)));
    names.forEach((x) => seen.add(x));
    if (assertions.some(({ node, a }) => within(node, block) && names.some((x) => reads(a.subject, x) || a.expected.some((e) => reads(e, x))))) return true;
    let found = false;
    walk(block, (n) => {
      if (!found && ts.isVariableDeclaration(n) && n.initializer !== undefined && names.some((x) => reads(n.initializer!, x))) found = readLater(n.name, block, seen);
    });
    return found;
  };

  return literals.some((literal) => {
    // in the assertion itself
    if (assertions.some(({ a }) => a.expected.some((e) => within(literal, e)) || (!inert(literal) && within(literal, a.subject)))) return true;
    if (inert(literal)) return false;
    for (let n: ts.Node = literal; n.parent !== undefined; n = n.parent) {
      const p = n.parent;
      // the value of a name (or the body of a named function) an assertion reads later, in the block that declares it
      if ((ts.isVariableDeclaration(p) && p.initializer === n) || (ts.isFunctionDeclaration(n) && n.name !== undefined)) {
        const name = ts.isVariableDeclaration(p) ? p.name : (n as ts.FunctionDeclaration).name!;
        let block: ts.Node = p;
        while (!ts.isBlock(block) && !ts.isSourceFile(block)) block = block.parent;
        if (readLater(name, block)) return true;
      }
      // a row of a table: the loop's body, or the test of `it.each`
      if (ts.isForOfStatement(p) && p.expression === n && assertions.some(({ node }) => within(node, p.statement))) return true;
      if (ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression) && p.expression.name.text === "each" && ts.isCallExpression(p.parent) && assertions.some(({ node }) => p.parent !== undefined && within(node, p.parent))) return true;
    }
    return false;
  });
}
