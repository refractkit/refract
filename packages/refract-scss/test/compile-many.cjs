// `node compile-many.cjs <sass package> <entry file>…`: one process for many compiles, so a suite of them takes seconds. Prints JSON, per entry: the CSS, and what the compiler said (the error, warnings, deprecations).
const sass = require(process.argv[2]);
const results = process.argv.slice(3).map((entry) => {
  let said = "";
  const hear = (message) => (said += `${message}\n`);
  try {
    return { css: sass.compile(entry, { logger: { warn: hear, debug: hear } }).css, said };
  } catch (e) {
    return { css: "", said: `${said}${e.message}\n` };
  }
});
process.stdout.write(JSON.stringify(results));
