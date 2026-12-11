/** The state scenarios start from, and helpers they share. IDs and statuses are those of a real run on a fresh database. */

import type { Packet, Row, State } from "./types.ts";

export const ANSWER = "Hello! What can I do for you?";

/**
 * A fresh daemon with both clients connected: the root conversation (#1) and its documents. The Telegram client's
 * group conversation took #8 to #13, so the first input is #14.
 */
export function base(): State {
  return {
    off: [],
    view: {
      entries: [],
      run: false,
      partial: "",
      inbox: [],
      failure: "",
      retry: "",
      gone: false,
    },
    db: {
      entries: [],
      tasks: [],
      submissions: [],
      documents: rootDocuments(),
      note: "",
      closed: false,
    },
    cli: { on: true, lines: [], status: "", input: "" },
    tg: { on: true, bubbles: [], typing: false, note: "" },
  };
}

/** The root conversation's documents once the daemon configured it, and the names of the others. */
export function rootDocuments(): Row[] {
  return [
    { id: 2, kind: "pi.live", text: "run: none", v: 1 },
    { id: 3, kind: "pi.inbox", text: "empty", v: 1 },
    { id: 4, kind: "pi.usage", text: "", v: 1 },
    { id: 5, kind: "pi.provider", text: "session ID", v: 1 },
    { id: 6, kind: "pi.agent", text: "model: claude-sonnet-5-5, instructions", v: 2 },
    { id: 7, kind: "folk.names", text: "telegram:-500 → #8", v: 1 },
  ];
}

/** Writes a document: a new revision of an existing one, or the first, with its ID. */
export function doc(s: State, kind: string, text: string, id?: number) {
  const found = s.db.documents.find((d) => d.kind === kind);

  if (found) {
    Object.assign(found, { text, v: found.v + 1 });

    return;
  }

  if (id === undefined) {
    throw new Error(`New document ${kind} needs an ID`);
  }

  s.db.documents.push({ id, kind, text, v: 1 });
}

/** A committed entry, in SQLite and in the view; `stored` when the row says more. */
export function entry(s: State, id: number, kind: string, text: string, stored = text) {
  s.db.entries.push({ id, kind, text: stored, v: 1 });
  s.view.entries.push({ id, kind, text });
}

/** A task's or submission's new status. */
export function update(rows: Row[], id: number, text: string) {
  const row = rows.find((r) => r.id === id);

  if (row === undefined) {
    throw new Error(`No row #${id}`);
  }

  Object.assign(row, { text, v: row.v + 1 });
}

/** The commit of an input on an idle conversation: its entry, the submission placed, a pending generation task, the run. */
export function submitted(s: State, text: string, id = 14) {
  entry(s, id, "pi.user", text);
  s.db.submissions.push({ id: id + 1, kind: "input", text: "placed", v: 1 });
  s.db.tasks.push({ id: id + 2, kind: "pi.generation", text: "pending", v: 1 });
  doc(s, "pi.live", "run: running");
  s.view.run = true;
}

/** The scheduler's first commits for a run's task: running, then the prompt, as a conversation's first request has it. */
export function prompted(s: State, task: number, id: number, prompt: string) {
  update(s.db.tasks, task, "running");
  entry(s, id, "pi.system", prompt);
}

/** Both screens after a CLI input: the CLI shows it and that a run works, Telegram quotes it and types. */
export function echoed(s: State, text: string) {
  s.cli.lines.push({ c: "me", t: `> ${text}` });
  s.cli.status = "working... (Ctrl+C aborts)";
  s.tg.bubbles.push({ c: "quote", t: `cli: ${text}` });
  s.tg.typing = true;
}

/** The answer's commit: its entry, the partial cleared, the generation task terminal, the submission done. */
export function answered(s: State, id: number, text: string, task: number, submission: number) {
  entry(s, id, "pi.assistant", text);
  update(s.db.tasks, task, "terminal");
  update(s.db.submissions, submission, `done → #${id}`);
  s.view.partial = "";
}

/** Both screens show an answer. */
export function shown(s: State, text: string) {
  s.cli.lines.push({ c: "", t: text });
  s.tg.bubbles.push({ c: "", t: text });
}

/** A view change reaching both clients. */
export function viewOps(label: string): Packet[][] {
  return [
    [["conv>chord", "ops", "view"]],
    [
      ["chord>cli", label, "view"],
      ["chord>tg", label, "view"],
    ],
  ];
}
