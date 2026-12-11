/** Repo paths: `data/` and the files in it. */

import { join } from "node:path";

const REPO_ROOT = join(import.meta.dirname, "../../..");

export const DATA_DIR = join(REPO_ROOT, "data");
export const DATABASE_FILE = join(DATA_DIR, "agent.sqlite");
export const SOCKET_FILE = join(DATA_DIR, "agent.sock");
