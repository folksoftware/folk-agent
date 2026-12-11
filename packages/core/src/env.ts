/** Loads an app's own `.env` into `process.env`. */

import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

export function loadEnv(file: URL) {
  if (existsSync(file)) {
    const env = readFileSync(file, "utf8");

    Object.assign(process.env, parseEnv(env));
  }
}
