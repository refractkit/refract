// Rewrites golden/constructs/ from the hand-traced files under golden/expected/ (Step 178). Run: pnpm --filter @theme-registry/theme-fixtures constructs
import { cutGoldens } from "../src/constructs-files.ts";

console.log(`cut ${cutGoldens()} construct files`);
