/** `pnpm check` step: fails when the architecture map's declarations no longer match the code. */

import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import { checkArchitecture } from "./architecture-map.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

// dependency-cruiser's JSON on stdin.
const cruise = JSON.parse(await text(process.stdin));
const problems = checkArchitecture(cruise, ROOT);

for (const problem of problems) {
  console.error(`architecture map: ${problem}`);
}

process.exitCode = problems.length > 0 ? 1 : 0;
