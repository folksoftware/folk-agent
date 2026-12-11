/** The agent's instructions: the last section of every conversation's system prompt. */

import { readFileSync } from "node:fs";

export function instructions() {
  const file = process.env.INSTRUCTIONS_FILE;

  if (!file) {
    throw new Error(
      "INSTRUCTIONS_FILE is not set: add INSTRUCTIONS_FILE=apps/daemon/instructions.md to apps/daemon/.env",
    );
  }

  return readFileSync(file, "utf8").trim();
}
