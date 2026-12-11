/** Scenario: a fact saved to memory, a reset, and the fact recalled from memory. */

import {
  answered,
  base,
  doc,
  echoed,
  entry,
  prompted,
  shown,
  submitted,
  update,
  viewOps,
} from "../state.ts";
import type { Scenario } from "../types.ts";

// From Urban Dictionary's "420".
const FACT =
  "remember: 420 started as '420 louis', the waldos met at 4:20 by the louis pasteur statue";
const NOTE = "trivia/420-origin";
const SAVED = "Noted.";
const QUESTION = "what did i tell you about 420?";
const RECALL =
  'You told me that "420" began as "420 Louis". The Waldos used to meet at 4:20 by the Louis Pasteur statue.';

export const memory: Scenario = {
  id: "memory",
  name: "Memory",
  intro: "You tell it something worth keeping, reset the conversation, and ask about it later.",
  initial: base,
  steps: [
    {
      title: "You tell it something lasting",
      text: "Stored like any input: the pi.user entry, the submission, a generation task.",
      refs: ["app.ts: onSubmit"],
      hl: ["cli", "conv", "db"],
      flow: [
        [["cli>chord", "submit({ text })", "call"]],
        [["chord>conv", "submit(input)", "call"]],
        [["conv>db", "commit", "commit"]],
        ...viewOps("append #14, run"),
      ],
      apply(s) {
        submitted(s, FACT);
        echoed(s, FACT);
      },
    },
    {
      title: "The model calls memory_write",
      text: "The prompt has a memory section: rules, the core note, a catalog of notes, still empty. The model answers with a memory_write call.",
      refs: ["memory/prompt.ts", "trace.ts: calls="],
      hl: ["task", "anth", "db"],
      flow: [
        [["conv>task", "context", "call"]],
        [["task>conv", "pi.system", "commit"]],
        [["task>anth", "stream request + tools", "ext"]],
        [["anth>task", "tool call: memory_write", "ext"]],
        [["task>conv", "call", "commit"]],
        [["conv>db", "commit", "commit"]],
      ],
      apply(s) {
        prompted(s, 16, 17, "date, memory (empty), instructions + tools");
        entry(s, 18, "pi.assistant", `→ memory_write ${NOTE}`);
        update(s.db.tasks, 16, "waiting");
        s.db.tasks.push({ id: 19, kind: "pi.tool", text: "memory_write: running", v: 2 });
      },
    },
    {
      title: "The tool writes the note",
      text: "In its own commit, into this conversation's folk.memory document in SQLite. No files: the tool cannot reach the filesystem.",
      refs: ["memory/tools.ts", "memory/doc.ts"],
      hl: ["task", "conv", "db"],
      flow: [[["task>conv", `folk.memory: ${NOTE}`, "commit"]], [["conv>db", "commit", "commit"]]],
      apply: (s) => doc(s, "folk.memory", `notes: ${NOTE}`, 20),
    },
    {
      title: "Commit: the tool result",
      text: `A pi.tool-result entry, “Saved ${NOTE}.”, and the tool task ends.`,
      refs: ["trace.ts: tool="],
      hl: ["conv", "db"],
      flow: [[["task>conv", "result", "commit"]], [["conv>db", "commit", "commit"]]],
      apply(s) {
        entry(s, 21, "pi.tool-result", `Saved ${NOTE}.`);
        update(s.db.tasks, 19, "memory_write: terminal");
      },
    },
    {
      title: "A prompt patch, then the confirmation",
      text: `The catalog now lists ${NOTE}, so the next request starts with a pi.system patch (a new Anthropic thread). The answer is one word.`,
      refs: ["pi-durable: pi.system"],
      hl: ["task", "anth", "cli", "tg"],
      flow: [
        [["task>conv", "pi.system patch", "commit"]],
        [["task>anth", "stream request", "ext"]],
        [["anth>task", "answer", "ext"]],
        [["task>conv", "final message", "commit"]],
        [["conv>db", "commit", "commit"]],
        ...viewOps("append #24, run done"),
        [["tg>tgapi", "sendMessage", "ext"]],
      ],
      apply(s) {
        update(s.db.tasks, 16, "terminal");
        s.db.tasks.push({ id: 22, kind: "pi.generation", text: "running", v: 2 });
        entry(s, 23, "pi.system", "patch: memory catalog");
        answered(s, 24, SAVED, 22, 15);
        doc(s, "pi.live", "run: none");
        s.view.run = false;
        shown(s, SAVED);
        s.cli.status = "";
        s.tg.typing = false;
      },
    },
    {
      title: "You reset",
      text: "A pi.reset entry, written by a submission of its own: the model no longer sees anything before it. Documents stay, folk.memory too.",
      refs: ["app.ts: /reset", "chat.reset()"],
      hl: ["cli", "conv", "db"],
      flow: [
        [["cli>chord", "reset()", "call"]],
        [["chord>conv", "reset", "call"]],
        [["conv>db", "commit", "commit"]],
        ...viewOps("append #25"),
        [["tg>tgapi", "sendMessage", "ext"]],
      ],
      apply(s) {
        entry(s, 25, "pi.reset", "context starts here");
        s.db.submissions.push({ id: 26, kind: "write", text: "done", v: 1 });
        s.cli.lines.push({ c: "help", t: "--- context reset ---" });
        s.tg.bubbles.push({ c: "", t: "Context reset." });
      },
    },
    {
      title: "Later, you ask",
      text: "A new input after the reset. Its context is only this question.",
      refs: ["app.ts: onSubmit"],
      hl: ["cli", "conv", "db"],
      flow: [
        [["cli>chord", "submit({ text })", "call"]],
        [["chord>conv", "submit(input)", "call"]],
        [["conv>db", "commit", "commit"]],
        ...viewOps("append #27, run"),
      ],
      apply(s) {
        submitted(s, QUESTION, 27);
        echoed(s, QUESTION);
      },
    },
    {
      title: "A fresh prompt carries the catalog",
      text: `After a reset the pi.system entry is a full baseline again. Its catalog lists ${NOTE}, so the model asks to read it.`,
      refs: ["memory/prompt.ts: renderMemory"],
      hl: ["task", "anth", "db"],
      flow: [
        [["conv>task", "context", "call"]],
        [["task>conv", "pi.system baseline", "commit"]],
        [["task>anth", "stream request + tools", "ext"]],
        [["anth>task", "tool call: memory_read", "ext"]],
        [["task>conv", "call", "commit"]],
        [["conv>db", "commit", "commit"]],
      ],
      apply(s) {
        prompted(s, 29, 30, `date, memory (catalog: ${NOTE}), instructions + tools`);
        entry(s, 31, "pi.assistant", `→ memory_read ${NOTE}`);
        update(s.db.tasks, 29, "waiting");
        s.db.tasks.push({ id: 32, kind: "pi.tool", text: "memory_read: running", v: 2 });
      },
    },
    {
      title: "The tool reads the note",
      text: "A read of the committed document: no change to it. The note's text comes back as the tool result.",
      refs: ["memory/tools.ts: memory_read"],
      hl: ["task", "conv", "db"],
      flow: [
        [["task>conv", "read folk.memory", "call"]],
        [["task>conv", "result", "commit"]],
        [["conv>db", "commit", "commit"]],
      ],
      apply(s) {
        entry(
          s,
          33,
          "pi.tool-result",
          `${NOTE}: 420 started as "420 louis": the Waldos met at 4:20 by the Louis Pasteur statue.`,
        );
        update(s.db.tasks, 32, "memory_read: terminal");
      },
    },
    {
      title: "The answer",
      text: "A new generation task sends the context with the note. The answer lands as in “One message”.",
      refs: ["cli transcript.ts", "telegram transcript.ts"],
      hl: ["anth", "cli", "tg"],
      flow: [
        [["task>anth", "stream request", "ext"]],
        [["anth>task", "answer", "ext"]],
        [["task>conv", "final message", "commit"]],
        [["conv>db", "commit", "commit"]],
        ...viewOps("append #35, clear"),
        [["tg>tgapi", "sendMessage", "ext"]],
      ],
      apply(s) {
        update(s.db.tasks, 29, "terminal");
        s.db.tasks.push({ id: 34, kind: "pi.generation", text: "running", v: 2 });
        answered(s, 35, RECALL, 34, 28);
        doc(s, "pi.live", "run: none");
        s.view.run = false;
        shown(s, RECALL);
        s.cli.status = "";
        s.tg.typing = false;
      },
    },
    {
      title: "What stayed",
      text: "The reset forgot the transcript, not the memory. folk.memory keeps every revision, one document per conversation, so a group never sees yours.",
      refs: ["memory/doc.ts: rewindable"],
      hl: ["db"],
    },
  ],
};
