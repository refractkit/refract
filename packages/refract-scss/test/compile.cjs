// `node compile.cjs <sass package> <entry file>`: one compile in its own process, so what a version writes to stderr is what a person sees. The CSS goes to stdout; an error to stderr with exit 1. Without an entry it prints the compiler's own version.
const sass = require(process.argv[2]);
if (process.argv[3] === undefined) {
  process.stdout.write(sass.info.split(/\s+/)[1]);
  process.exit(0);
}
try {
  process.stdout.write(sass.compile(process.argv[3]).css);
} catch (e) {
  process.stderr.write(`${e.message}\n`);
  process.exitCode = 1;
}
