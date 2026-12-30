/** Writes REFERENCE.md from the manifest; `--check` fails when it is stale. */
import { readFileSync, writeFileSync } from "node:fs";

import { reference } from "../src/help.ts";
import { loadManifest } from "../src/manifest.ts";

const file = new URL("../REFERENCE.md", import.meta.url);
const want = reference(loadManifest().tools);
if (!process.argv.includes("--check")) writeFileSync(file, want);
else if (readFileSync(file, "utf8") !== want) {
  console.error("REFERENCE.md is stale: node scripts/reference.ts");
  process.exitCode = 1;
}
