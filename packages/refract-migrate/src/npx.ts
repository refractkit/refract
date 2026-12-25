// The package's own bin, `refract-migrate`, so a 0.1 project can run `npx @refractkit/migrate <config>` (the deprecation line, Q1400, Q1413):
// the same as `refract migrate <args>`, all arguments passed through. npx installs core with it (a peer).
import { runMigrate } from "./cli.js";

runMigrate(process.argv.slice(2), { cwd: process.cwd(), stdout: process.stdout, stderr: process.stderr }).then(
  (code) => {
    process.exitCode = code;
  },
  (e: unknown) => {
    process.stderr.write(`${e instanceof Error ? (e.stack ?? e.message) : String(e)}\nrefract migrate hit an internal error: please report it\n`);
    process.exitCode = 70;
  },
);
