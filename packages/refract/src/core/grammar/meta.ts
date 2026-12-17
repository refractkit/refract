// Metadata keys (A0002.4): on the top level, on any value written in token form, and on every owner. Later steps spread META into owners.
import { opt, rec, str, unknown } from "../schema/builder.js";

export const META = { $description: opt(str()), $extensions: opt(rec(str(), unknown(), { mapNull: false })) };
