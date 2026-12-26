// The one script core's `refract` bin runs for this package's commands (ADR 0011 decision 8): `node dist/bin.cjs <command> <args>`; the command is the first argument.
import { audit } from "./audit.js";
import { envelope } from "./envelope.js";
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
      const text = e instanceof Error ? (e.stack ?? e.message) : String(e);
      // under --json an internal error is an envelope too (core's `cli.internal`, exit 70); the stack goes to stderr either way
      if (args.includes("--json")) process.stdout.write(`${JSON.stringify(envelope(command ?? "", 70, [{ code: "cli.internal", level: "error", path: "", problem: e instanceof Error ? e.message : String(e), fix: "please report it" }]))}\n`);
      process.stderr.write(`${text}\nrefract ${command ?? ""} hit an internal error: please report it\n`);
      process.exitCode = 70;
    },
  );
}
