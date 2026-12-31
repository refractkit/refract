// `node scss-compile.cjs <sass package> <project folder> <entry file>`: one compile with the project folder on the load path, as the report's lines are written for. The Sass versions are the scss package's own.
const { createRequire } = require("node:module");
const { join } = require("node:path");
const [pkg, root, entry] = process.argv.slice(2);
const sass = createRequire(join(__dirname, "../../refract-scss/package.json"))(pkg);
try {
  process.stdout.write(sass.compile(entry, { loadPaths: [root] }).css);
} catch (e) {
  process.stderr.write(`${e.message}\n`);
  process.exitCode = 1;
}
