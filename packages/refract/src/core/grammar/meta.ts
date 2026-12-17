// Metadata keys (A0002.4): on the top level, on any value written in token form, and on every owner. Later steps spread META into owners.
import { opt, rec, str, unknown } from "../schema/builder.js";

// `$extensions` keys are vendor names with a dot (DTCG: reverse-domain, `com.figma`), which no Refract name has, so the
// TS index signature types them apart from the owner's children (Q548).
const vendorKey = str({
  pattern: /\./,
  what: "a vendor key",
  tsKey: "`${string}.${string}`",
  patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not a vendor key`, fix: "write a reverse-domain key with a dot (com.figma, org.example.tool)" }),
});
export const META = { $description: opt(str()), $extensions: opt(rec(vendorKey, unknown(), { mapNull: false })) };
