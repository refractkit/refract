// Compares the per-OS output hashes the release-checks cell `output-hash` wrote (M1.T9.S9, step 263b).
//
//   node scripts/release-checks/compare.mjs <dir with output-hashes-<os>.json files> [--gate]
//   --gate: both Linux and macOS must be there (CI); without it a missing side is "nothing to compare", exit 0.
//
// Linux against macOS is a gate (exit 1 with the list of differing files); Windows against Linux is reported (a CRLF or path
// difference is a finding, not a gate). The report goes to stdout (and to $GITHUB_STEP_SUMMARY when set).
import { appendFileSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
const gate = process.argv.includes("--gate");
if (dir === undefined) {
  console.error("usage: compare.mjs <folder>");
  process.exit(2);
}
/** Finds output-hashes-<os>.json anywhere under the folder (download-artifact puts each artifact in its own subfolder). */
const find = (d, name) => {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    if (e.isDirectory()) {
      const r = find(join(d, e.name), name);
      if (r) return r;
    } else if (e.name === name) return join(d, e.name);
  }
  return undefined;
};
const load = (os) => {
  const f = existsSync(dir) ? find(dir, `output-hashes-${os}.json`) : undefined;
  return f ? JSON.parse(readFileSync(f, "utf8")).files : undefined;
};
function diff(a, b) {
  const out = [];
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (a[k] === undefined) out.push(`${k}: only in the second`);
    else if (b[k] === undefined) out.push(`${k}: only in the first`);
    else if (a[k] !== b[k]) out.push(`${k}: differs`);
  }
  return out.sort();
}
const lines = [];
let fail = false;
const [mac, linux, win] = [load("macos"), load("linux"), load("windows")];
for (const [n, v] of [["macos", mac], ["linux", linux], ["windows", win]]) if (v === undefined) lines.push(`${n}: no output-hashes-${n}.json (the output-hash cell did not write one)`);
if (mac && linux) {
  const d = diff(linux, mac);
  lines.push(d.length === 0 ? `linux = macos: ${Object.keys(linux).length} files byte-equal (gate: pass)` : `linux != macos (gate: FAIL), ${d.length} files:\n${d.map((x) => `  ${x}`).join("\n")}`);
  fail ||= d.length > 0;
} else {
  lines.push(`linux vs macos: nothing to compare (a side is missing)${gate ? " (gate: FAIL)" : ""}`);
  fail ||= gate;
}
if (win && linux) {
  const d = diff(linux, win);
  lines.push(d.length === 0 ? `windows = linux: ${Object.keys(win).length} files byte-equal (report only)` : `windows != linux (report only, not a gate), ${d.length} files:\n${d.map((x) => `  ${x}`).join("\n")}`);
}
const text = lines.join("\n");
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Output hashes\n\n\`\`\`\n${text}\n\`\`\`\n`);
process.exit(fail ? 1 : 0);
