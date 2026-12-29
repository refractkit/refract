// The range of `@refractkit/core` this package is published against: its own `peerDependencies["@refractkit/core"]`, as the package manager writes it into the published package.json.
// In the workspace the peer is `workspace:^` (pnpm publishes `^<core's version>`), so the build resolves it the same way from core's package.json. A plain range is used as written.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const read = (rel) => JSON.parse(readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8"));

/** The published form of one peer range. */
export function published(peer, coreVersion) {
  const w = /^workspace:(.*)$/.exec(peer);
  if (w === null) return peer;
  const kind = w[1];
  if (kind === "^" || kind === "~") return `${kind}${coreVersion}`;
  if (kind === "*" || kind === "") return coreVersion;
  return kind;
}

export function coreRange() {
  const own = read("../package.json");
  return published(own.peerDependencies["@refractkit/core"], read("../../refract/package.json").version);
}
