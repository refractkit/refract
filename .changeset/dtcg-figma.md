---
"@refractkit/core": patch
"@refractkit/dtcg": patch
---

New: `{ use: "dtcg", for: "figma" }` writes the token files Figma's variables import takes, into `refract/figma/`: a folder for each collection and a complete file for each mode, with lengths in px, times in s and one font name. What Figma has no variable for is named in a note. Also: a mode named `island` with a value of an island's name no longer stops the DTCG export (its file is `island_mode.<value>.tokens.json`).
