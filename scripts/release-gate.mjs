// `pnpm release` refuses until the 0.2.0 go (D1): the nine 0.2.0 packages are versioned and unpublished.
// Set REFRACT_RELEASE_GO=1 for the real release run (RELEASING.md).
import { fileURLToPath } from "node:url";
import { unreleasedShared } from "./guard-changesets.mjs";

if (process.env.REFRACT_RELEASE_GO !== "1") {
  console.error(
    "\n\u2717 release-gate: `pnpm release` is off until the 0.2.0 go.\n" +
      "  The 0.2.0 versions are set but nothing is published.\n" +
      "  For the real release run: REFRACT_RELEASE_GO=1 pnpm release (see RELEASING.md).\n",
  );
  process.exit(1);
}

// What the adapters bundle must not stay behind in an old release (needs the release tags, so it runs here, not in CI).
const stale = unreleasedShared(fileURLToPath(new URL("..", import.meta.url)));
if (stale.length > 0) {
  console.error("\n\u2717 release-gate: the shared printing code changed since a release that bundles it, and that package is not being released:");
  for (const s of stale) console.error(`    ${s.tag}: ${s.files.join(", ")}`);
  console.error("  Add a changeset for the package and run `pnpm version-packages`.\n");
  process.exit(1);
}
