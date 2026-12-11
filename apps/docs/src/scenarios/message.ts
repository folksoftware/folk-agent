/** Scenario: one CLI message through storage, model and view to both screens. */

import {
  ANSWER,
  answered,
  base,
  doc,
  echoed,
  prompted,
  shown,
  submitted,
  viewOps,
} from "../state.ts";
import type { Scenario } from "../types.ts";

export const message: Scenario = {
  id: "message",
  name: "One message",
  intro: "You type “hello” in the CLI.",
  initial: base,
  steps: [
    {
      title: "You type “hello” and press Enter",
      text: "Keys stay in the CLI until Enter.",
      refs: ["apps/cli/src/app.ts"],
      hl: ["cli"],
      apply(s) {
        s.cli.input = "hello";
      },
    },
    {
      title: "The CLI calls chat.submit()",
      text: "One method call. The CLI does not wait: what it shows comes back through the view.",
      refs: ["app.ts: onSubmit"],
      hl: ["cli", "chord"],
      flow: [[["cli>chord", "submit({ text })", "call"]]],
      apply(s) {
        s.cli.input = "";
      },
    },
    {
      title: "Chat hands it to pi-durable",
      text: 'Chat(root) turns the call into submit({ type: "input" }).',
      refs: ["apps/daemon/src/host.ts"],
      hl: ["chord", "conv"],
      flow: [[["chord>conv", "submit(input)", "call"]]],
    },
    {
      title: "Commit: the input is stored",
      text: "One atomic commit: the pi.user entry, the submission (placed), a pending generation task, the run.",
      refs: ["pi-durable: submit"],
      hl: ["conv", "db"],
      flow: [[["conv>db", "commit", "commit"]]],
      apply: (s) => submitted(s, "hello"),
    },
    {
      title: "The view changes; every watcher gets the diff",
      text: "Clients get only the operations. The CLI draws the message; Telegram quotes it and shows typing.",
      refs: ["host.ts: self.follow", "cli transcript.ts", "telegram transcript.ts"],
      hl: ["cli", "tg"],
      flow: [...viewOps("append #14, run"), [["tg>tgapi", "sendMessage (quote)", "ext"]]],
      apply: (s) => echoed(s, "hello"),
    },
    {
      title: "The scheduler runs the task; the prompt goes first",
      text: "The task turns running. A conversation's first request appends a pi.system entry: the date, the memory, the instructions and the tools.",
      refs: ["pi-durable: pi.generation", "apps/daemon/src/extensions.ts"],
      hl: ["task", "conv", "db"],
      flow: [
        [["conv>task", "context", "call"]],
        [["task>conv", "pi.system", "commit"]],
        [["conv>db", "commit", "commit"]],
      ],
      apply: (s) => prompted(s, 16, 17, "date, memory, instructions + tools"),
    },
    {
      title: "Request to Anthropic",
      text: "One streaming request: model, messages, and a session ID for the prompt cache.",
      refs: ["pi-ai"],
      hl: ["task", "anth"],
      flow: [[["task>anth", "stream request", "ext"]]],
    },
    {
      title: "Text streams in",
      text: "The partial answer is one field in pi.live, rewritten about every 100 ms. The CLI redraws it below your message; Telegram ignores it.",
      refs: ["cli transcript.ts"],
      hl: ["task", "cli"],
      flow: [
        [["anth>task", '"Hello! What"', "ext"]],
        [["task>conv", "partial", "commit"]],
        [["conv>chord", "ops", "view"]],
        [
          ["chord>cli", "set partial", "view"],
          ["chord>tg", "set partial (ignored)", "view"],
        ],
      ],
      apply(s) {
        s.view.partial = "Hello! What";
      },
    },
    {
      title: "…and keeps growing",
      text: "About once a second the latest partial reaches SQLite: a crash loses at most a second.",
      refs: ["persistWithinMs ≈ 1 s"],
      hl: ["db"],
      flow: [
        [["anth>task", '"can I do for you?"', "ext"]],
        [["task>conv", "partial", "commit"]],
        [
          ["conv>db", "store latest partial", "commit"],
          ["conv>chord", "ops", "view"],
        ],
        [["chord>cli", "set partial", "view"]],
      ],
      apply(s) {
        s.view.partial = ANSWER;
        doc(s, "pi.live", "run + partial (latest)");
      },
    },
    {
      title: "Commit: the answer",
      text: "One commit: the pi.assistant entry, the partial cleared, the run ended, the task terminal, the submission done, usage.",
      refs: ["pi-durable"],
      hl: ["conv", "db"],
      flow: [
        [["anth>task", "done", "ext"]],
        [["task>conv", "final message", "commit"]],
        [["conv>db", "commit", "commit"]],
      ],
      apply(s) {
        answered(s, 18, ANSWER, 16, 15);
        doc(s, "pi.live", "run: none");
        doc(s, "pi.usage", "tokens + cost");
        s.view.run = false;
      },
    },
    {
      title: "Both screens show the answer",
      text: "Both render the same new entry: the CLI as Markdown, Telegram as a message.",
      refs: ["cli transcript.ts", "telegram transcript.ts", "telegram-md-entities"],
      hl: ["cli", "tg"],
      flow: [...viewOps("append #18, clear"), [["tg>tgapi", "sendMessage", "ext"]]],
      apply(s) {
        shown(s, ANSWER);
        s.cli.status = "";
        s.tg.typing = false;
      },
    },
    {
      title: "What stayed",
      text: "Three entries: your input, the prompt, the answer. The stream was never stored chunk by chunk.",
      refs: ["data/agent.sqlite"],
      hl: ["db"],
    },
  ],
};
