/** When the silent memory passes run: after enough new notes in a conversation, and daily for whatever came in. */

import type { Context } from "@folk-agent/link";
import type { Conversation } from "@folk-agent/runtime";
import { Names } from "../conversations.ts";
import { Digest, digest, type DigestDeps } from "./digest.ts";

type Open = (name: string, context: Context) => Promise<Conversation>;

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const AFTER_NOTES = 30;
const EVERY_MS = 24 * HOUR;
// Soon after a start, so a deploy runs overdue passes without waiting an hour.
const FIRST_CHECK_MS = MINUTE;

export function createDigests(deps: DigestDeps, open: Open, context: Context) {
  /** Notes since the last pass, counted in this process; a restart starts over, the daily check covers the rest. */
  const counts = new Map<string, number>();
  const running = new Map<string, Promise<unknown>>();

  /** One pass per conversation at a time. A failure is logged, not thrown: the next trigger redoes the pass. */
  function run(name: string) {
    const current = running.get(name);

    if (current) {
      return current;
    }

    counts.set(name, 0);

    const pass = open(name, context)
      .then((conversation) => digest(deps, conversation, name, context))
      .catch((error: unknown) => console.error("digest:", name, error))
      .finally(() => running.delete(name));

    running.set(name, pass);

    return pass;
  }

  /** Runs every named conversation whose last pass is older than `EVERY_MS`; a pass with nothing new is free. */
  async function check() {
    const names = await deps.harness.snapshot(Names, context);

    for (const name of Object.keys(names?.ids ?? {})) {
      // oxlint-disable-next-line no-await-in-loop -- one conversation after another
      if (await due(name)) {
        void run(name);
      }
    }
  }

  async function due(name: string) {
    const { id } = await open(name, context);
    const state = await deps.harness.snapshot(Digest, id, context);
    const last = state?.at;

    return last === undefined || last === "" || Date.now() - Date.parse(last) >= EVERY_MS;
  }

  const first = setTimeout(() => void check(), FIRST_CHECK_MS);
  const timer = setInterval(() => void check(), HOUR);

  return {
    /** Counts a note; at `AFTER_NOTES` the conversation gets a pass. */
    noted(name: string) {
      const count = (counts.get(name) ?? 0) + 1;

      counts.set(name, count);

      if (count >= AFTER_NOTES) {
        void run(name);
      }
    },
    stop() {
      clearTimeout(first);
      clearInterval(timer);
    },
  };
}
