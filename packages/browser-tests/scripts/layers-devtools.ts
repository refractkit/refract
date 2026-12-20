// M1.T6.S20 (question 83): writes pages/layers-devtools.css, the golden's printed theme.css (single file) and its island file, for pages/layers-devtools.html. The page is looked at by hand in Firefox and Safari devtools (README, "Devtools display of the layers").
//
//   pnpm --filter @theme-registry/browser-tests layers:devtools
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { devtoolsCss } from "../src/toolchain.ts";

const out = await devtoolsCss();
writeFileSync(fileURLToPath(new URL("../pages/layers-devtools.css", import.meta.url)), out);
console.log(`pages/layers-devtools.css: ${out.length} bytes, ${(out.match(/@layer [^{;]+\{/g) ?? []).length} layer blocks`);
