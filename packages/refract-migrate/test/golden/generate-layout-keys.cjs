// How test/fixtures/0.1/layout-keys.json was produced: the keys of 0.1's layout structure types, read from its source with the TypeScript compiler (so a key 0.1 adds is not missed by a hand-typed list).
//
//   node packages/refract-migrate/test/golden/generate-layout-keys.cjs <path to the 0.1 library>/packages
//
// For each type it writes the keys of its object members, and the keys of the element of a `responsive` list under `<Type>.responsive[]`.
const { writeFileSync, readFileSync } = require("node:fs");
const { join } = require("node:path");
const ts = require("typescript");

const lib = process.argv[2];
if (!lib) throw new Error("usage: node generate-layout-keys.cjs <0.1 library>/packages");
const file = join(lib, "refract/src/subsystems/layout/types.ts");
const src = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
const types = {};
for (const st of src.statements) if (ts.isTypeAliasDeclaration(st)) types[st.name.text] = st.type;

const members = (node) => {
  if (ts.isTypeLiteralNode(node)) return node.members.filter(ts.isPropertySignature);
  if (ts.isUnionTypeNode(node)) return node.types.flatMap(members);
  if (ts.isParenthesizedTypeNode(node)) return members(node.type);
  if (ts.isTypeReferenceNode(node) && types[node.typeName.text]) return members(types[node.typeName.text]);
  return [];
};
const out = {};
for (const name of ["ColumnsConfig", "GridDefinition", "StackDefinition", "ContainerVariantRaw", "ContainerRaw", "LayoutScaleExtras"]) {
  const keys = [];
  for (const m of members(types[name])) {
    const k = m.name.text;
    keys.push(k);
    if (k === "responsive" && m.type) {
      const t = ts.isArrayTypeNode(m.type) ? m.type.elementType : ts.isTypeReferenceNode(m.type) && m.type.typeArguments ? m.type.typeArguments[0] : m.type;
      out[`${name}.responsive[]`] = members(t).map((e) => e.name.text);
    }
  }
  out[name] = keys;
}
// the forms that are not a key: a number, a string
out["forms"] = ["ColumnsValue (number)", "ContainerRaw (string)", "ContainerVariantRaw (string)"];
writeFileSync(join(__dirname, "..", "fixtures", "0.1", "layout-keys.json"), JSON.stringify(out, null, 1) + "\n");
