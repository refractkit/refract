// The component templates `init --starter` copies into an app's `src/components/` (ADR 0006 decision 4): the file names and the folder they are in.
import { resolve } from "node:path";

/** The template file names, in the order the starter lists them. */
export const templates = ["button.theme.ts", "field.theme.ts", "card.theme.ts", "dialog.theme.ts", "menu.theme.ts"] as const;
/** The absolute path of the folder holding the template files (`templates/components/` of this package). */
export const templatesDir: string = resolve(__dirname, "../templates/components");
