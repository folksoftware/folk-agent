/** The memory document: one per conversation, its notes by path. */

import { defineDoc } from "@folk-agent/runtime";

export type Note = { description: string; readIf: string; body: string; updated: string };
export type MemoryState = { notes: Record<string, Note> };
/** A note as a tool writes it; the core note needs no description or read-if. */
export type NoteWrite = { path: string; body: string; description?: string; readIf?: string };

type NoteFields = Pick<Note, "description" | "readIf" | "body">;

/** The note in every request; the others are listed in the catalog and read when needed. */
export const CORE = "core";

const PATH_PATTERN = "^[a-z0-9][a-z0-9_-]*(/[a-z0-9][a-z0-9_-]*)*$";
const PATH = new RegExp(PATH_PATTERN);
const MAX_PATH = 80;
const MAX_CORE = 2000;
const MAX_BODY = 20_000;

/** A note path in a tool's parameters. */
export const PATH_SCHEMA = { type: "string", pattern: PATH_PATTERN, maxLength: MAX_PATH } as const;

export const Memory = defineDoc<MemoryState>({
  kind: "folk.memory",
  version: 1,
  // Per conversation: a group never sees what the owner's conversation remembers.
  scope: "conversation",
  // Every revision stays readable (`snapshotAsOf`).
  history: "rewindable",
  fork: "current",
  initial: () => ({ notes: {} }),
  // A full copy every 20 changes, so reading never replays more.
  checkpointWhen: (_value, _ops, { deltasSinceBase }) => deltasSinceBase >= 20,
});

/** What is wrong with a note, told so the model can fix it; undefined when nothing is. */
export function noteProblem(path: string, { description, readIf, body }: NoteFields) {
  if (path.length > MAX_PATH || !PATH.test(path)) {
    return `"${path}" is not a note path: lowercase, like people/anna.`;
  }

  if (path !== CORE && (description === "" || readIf === "")) {
    return `"${path}" needs description and readIf.`;
  }

  const max = path === CORE ? MAX_CORE : MAX_BODY;

  if (body.length > max) {
    return `"${path}" would be ${body.length} characters; the limit is ${max}. Move detail into a note.`;
  }

  return undefined;
}

/** Throws what `noteProblem` finds. */
export function checkNote(path: string, note: NoteFields) {
  const problem = noteProblem(path, note);

  if (problem !== undefined) {
    throw new Error(problem);
  }
}
