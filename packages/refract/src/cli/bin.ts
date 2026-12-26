// The `refract` executable (ADR 0011 decision 8): calls `main` with the process, and exits with its code. `main` answers SIGINT and SIGTERM itself: it forwards them to a
// command it dispatched and ends with the child's code, or ends a build with 130 and 143.
import { main } from "./index.js";

main(process.argv.slice(2), { cwd: process.cwd(), stdout: process.stdout, stderr: process.stderr, inherit: true, isTTY: process.stdout.isTTY === true && process.stderr.isTTY === true, ...(process.stdout.columns !== undefined && { columns: process.stdout.columns }), env: process.env, platform: process.platform }).then(
  (code) => {
    process.exitCode = code;
  },
  (e: unknown) => {
    process.stderr.write(`${e instanceof Error ? (e.stack ?? e.message) : String(e)}\nrefract hit an internal error: please report it\n`);
    process.exitCode = 70;
  },
);
