// `pnpm release` refuses until the 0.2.0 go (D1): the eight 0.2.0 packages are versioned and unpublished, and the READMEs and
// CHANGELOG entries are stubs until steps 261b and S22. Set REFRACT_RELEASE_GO=1 for the real release run (RELEASING.md).
if (process.env.REFRACT_RELEASE_GO !== "1") {
  console.error(
    "\n✗ release-gate: `pnpm release` is off until the 0.2.0 go (D1).\n" +
      "  The 0.2.0 versions are set but nothing is published; READMEs and CHANGELOG entries are stubs until 261b and S22.\n" +
      "  For the real release run: REFRACT_RELEASE_GO=1 pnpm release (see RELEASING.md).\n",
  );
  process.exit(1);
}
