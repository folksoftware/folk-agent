/** One silent memory pass: what a conversation said since the last pass, turned into memory changes by one model call. */

import { logger, messageText } from "@folk-agent/core";
import type { Context } from "@folk-agent/link";
import { type Models, type Tool, validateToolCall } from "@folk-agent/models";
import {
  type Conversation,
  type Cursor,
  defineDoc,
  type EntryId,
  type Harness,
  type ModelRef,
} from "@folk-agent/runtime";
import { INPUT_ENTRY, NOTE_ENTRY } from "../entries.ts";
import { CORE, Memory, type MemoryState, type Note, noteProblem, PATH_SCHEMA } from "./doc.ts";

export type DigestDeps = { harness: Harness; models: Models; model: ModelRef };

type Notes = Record<string, Note>;
type Changes = {
  write: { path: string; body: string; description?: string; readIf?: string }[];
  delete: string[];
};
type Outcome = { written: string[]; deleted: string[]; skipped: string[] };

const log = logger("daemon");
const PAGE_SIZE = 200;
const NO_CHANGES: Changes = { write: [], delete: [] };

const start = () => ({ upTo: 0, at: "" });

/** Where the last pass stopped, and when it ran. */
export const Digest = defineDoc<{ upTo: number; at: string }>({
  kind: "folk.digest",
  // Version 2 keeps facts said as jokes: everything is read again once.
  version: 2,
  migrate: start,
  scope: "conversation",
  history: "latest",
  fork: "initial",
  initial: start,
  checkpointWhen: () => true,
});

/** Entries with something said: inputs, notes, answers. */
const SAID = new Set(["pi.user", INPUT_ENTRY, NOTE_ENTRY, "pi.assistant"]);

const SYSTEM = `You keep the long-term memory of an assistant in a group chat. You get the memory's current notes and the chat since the last pass. Call update_memory once with what is worth keeping; empty lists when nothing is.
- Keep facts about the people: age, family, where they live and work, plans, habits, tastes (what they read, watch, play, eat), what they like or hate, who is close to whom, running jokes. Keep a fact even when it is said as a joke, if it is plausibly true, and say how it came up. Example: "За 42 года 2 раза у парикмахера был" -> "About 42 (joked he has been to a barber twice in 42 years)."
- Skip what holds no fact (reactions, insults, filler) and the moment: where someone is right now, how they feel today, who is on which metro line. Skip anything you could look up, and secrets (passwords, keys, codes).
- One note per person, people/<name> under the name they write as, in lowercase Latin letters (people/erik). Notes for the group's shared topics if any. "${CORE}" holds the few facts nearly every reply needs; keep it short.
- To change a note, write it whole: path, body, and for notes other than ${CORE} a one-line description and readIf. Merge new facts into existing notes; delete what the chat shows is no longer true.
- Change only what the chat supports. Write notes in English.`;

const UPDATE: Tool = {
  name: "update_memory",
  description: "The memory changes from this pass.",
  // Long calls came back as broken JSON; the provider enforces the schema where it can.
  constrainedSampling: { type: "json_schema", strict: "prefer" },
  parameters: {
    type: "object",
    properties: {
      write: {
        type: "array",
        items: {
          type: "object",
          properties: {
            path: PATH_SCHEMA,
            body: { type: "string" },
            description: { type: "string" },
            readIf: { type: "string" },
          },
          required: ["path", "body"],
          additionalProperties: false,
        },
      },
      delete: { type: "array", items: PATH_SCHEMA },
    },
    required: ["write", "delete"],
    additionalProperties: false,
  },
};

/**
 * Runs one pass over `conversation`. Without new notes it only moves the cursor: the model saw addressed messages in
 * their runs. Memory changes and the cursor commit together, so a failed pass is redone in full next time. A note the
 * agent changed while the pass ran stays as the agent wrote it.
 */
export async function digest(
  { harness, models, model }: DigestDeps,
  conversation: Conversation,
  name: string,
  context: Context,
) {
  const state = (await harness.snapshot(Digest, conversation.id, context)) ?? start();
  const { lines, notes, last } = await saidSince(conversation, state.upTo, context);

  if (last === state.upTo) {
    return;
  }

  const read = (await harness.snapshot(Memory, conversation.id, context)) ?? { notes: {} };
  const { changes, tokens } =
    notes > 0 ? await ask(models, model, read, lines) : { changes: NO_CHANGES, tokens: undefined };

  const outcome = await harness.commit(async (tx) => {
    const memory = await tx.doc(Memory, conversation.id);
    const cursor = await tx.doc(Digest, conversation.id);
    const updated = new Date().toISOString();
    const applied = apply(changes, memory.notes, read.notes, updated);

    Object.assign(cursor, { upTo: last, at: updated });

    return applied;
  }, context);

  log.info("digest", {
    conversation: name,
    lines: lines.length,
    notes,
    written: list(outcome.written),
    deleted: list(outcome.deleted),
    skipped: list(outcome.skipped),
    tokens,
  });
}

/** What was said after entry `upTo`, oldest first, the newest entry ID, and how many lines were notes. */
async function saidSince(conversation: Conversation, upTo: number, context: Context) {
  const lines: string[] = [];
  const range = { minEntryId: (upTo + 1) as EntryId, order: "ascending" as const };
  let notes = 0;
  let last = upTo;
  let cursor: Cursor | undefined;

  do {
    // oxlint-disable-next-line no-await-in-loop -- pages follow each other
    const page = await conversation.entries(range, PAGE_SIZE, cursor, context);

    for (const entry of page.items) {
      const message = entry.model?.[0];
      const text = message && SAID.has(entry.kind) ? messageText(message).trim() : "";

      last = Number(entry.id);

      if (text === "") {
        continue;
      }

      lines.push(message?.role === "assistant" ? `assistant: ${text}` : text);

      if (entry.kind === NOTE_ENTRY) {
        notes++;
      }
    }

    cursor = page.next;
  } while (cursor !== undefined);

  return { lines, notes, last };
}

/** One model call: the memory and the chat in, the changes out. */
async function ask(models: Models, model: ModelRef, read: MemoryState, lines: string[]) {
  const resolved = models.getModel(model.provider, model.modelId);

  if (resolved === undefined) {
    throw new Error(`Unknown model ${model.provider}/${model.modelId}`);
  }

  const user = { role: "user" as const, content: prompt(read, lines), timestamp: Date.now() };
  const request = { systemPrompt: SYSTEM, messages: [user], tools: [UPDATE] };
  const answer = await models.complete(resolved, request);

  if (answer.stopReason === "error") {
    throw new Error(answer.errorMessage ?? "model error");
  }

  const call = answer.content.find(
    (block) => block.type === "toolCall" && block.name === UPDATE.name,
  );
  const changes =
    call?.type === "toolCall" ? (validateToolCall([UPDATE], call) as Changes) : NO_CHANGES;
  const tokens = `${answer.usage.input}/${answer.usage.output}`;

  return { changes, tokens };
}

function prompt({ notes }: MemoryState, lines: string[]): string {
  const current = Object.fromEntries(
    Object.entries(notes).map(([key, { description, readIf, body }]) => [
      key,
      { description, readIf, body },
    ]),
  );
  const chat = lines.join("\n");

  return `Current notes:\n${JSON.stringify(current, null, 2)}\n\nChat since the last pass, oldest first ("assistant" is you):\n${chat}`;
}

/** Applies `changes` to `notes`, skipping invalid notes and notes changed since they were `read`. */
function apply(changes: Changes, notes: Notes, read: Notes, updated: string): Outcome {
  const outcome: Outcome = { written: [], deleted: [], skipped: [] };
  const unchanged = (key: string) => notes[key]?.updated === read[key]?.updated;

  for (const { path: key, body, description = "", readIf = "" } of changes.write) {
    const note = { description, readIf, body, updated };

    if (noteProblem(key, note) !== undefined || !unchanged(key)) {
      outcome.skipped.push(key);
      continue;
    }

    notes[key] = note;
    outcome.written.push(key);
  }

  for (const key of changes.delete) {
    if (!(key in notes) || !unchanged(key)) {
      outcome.skipped.push(key);
      continue;
    }

    delete notes[key];
    outcome.deleted.push(key);
  }

  return outcome;
}

/** Paths for a log field; omitted when none. */
function list(keys: string[]) {
  return keys.length > 0 ? keys.join(",") : undefined;
}
