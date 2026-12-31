// `node compile-many.cjs <sass package> <entry file>...`: many compiles in one process (loading a compiler costs far more than a compile). Each entry's CSS or error message goes to stdout as JSON; whatever the
// compiler warns about goes to stderr, as a person would see it.
const sass = require(process.argv[2]);
const out = process.argv.slice(3).map((entry) => {
  try {
    return { ok: true, css: sass.compile(entry).css };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});
process.stdout.write(JSON.stringify(out));
