// The one script core's `refract` bin runs for this package's commands (ADR 0011 decision 8): `node dist/bin.js <command> <args>`; the command is the first argument.
import { audit } from "./audit.js";
import { explain } from "./explain.js";

const [command, ...args] = process.argv.slice(2);
const commands: Record<string, (args: readonly string[]) => Promise<number>> = {
  audit: (a) => audit(a, { cwd: process.cwd(), stdout: process.stdout, stderr: process.stderr }),
  explain: (a) => explain(a, { cwd: process.cwd(), stdout: process.stdout, stderr: process.stderr }),
};
const run = command === undefined ? undefined : Object.prototype.hasOwnProperty.call(commands, command) ? commands[command] : undefined;
if (run === undefined) {
  process.stderr.write(`refract-tools: ${command === undefined ? "no command given" : `unknown command ${command}`} (this package runs: ${Object.keys(commands).join(", ")}); use refract <command>\n`);
  process.exitCode = 2;
} else {
  run(args).then(
    (code) => {
      process.exitCode = code;
    },
    (e: unknown) => {
      process.stderr.write(`${e instanceof Error ? (e.stack ?? e.message) : String(e)}\nrefract ${command ?? ""} hit an internal error: please report it\n`);
      process.exitCode = 70;
    },
  );
}
