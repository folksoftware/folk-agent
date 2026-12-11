/** Scenario: the daemon dies mid-answer, restarts, and the answer still lands. */

import { ANSWER, answered, doc, entry, shown, update, viewOps } from "../state.ts";
import type { Scenario } from "../types.ts";
import { busy } from "./busy.ts";

const CUT = "Hello! What";

export const crash: Scenario = {
  id: "crash",
  name: "Crash",
  intro: "The daemon dies mid-answer. Nothing committed is lost.",
  initial() {
    const s = busy.initial();

    s.view.partial = "Hello! What can I";
    s.tg.bubbles = [{ c: "quote", t: "cli: hello" }];
    doc(s, "pi.live", `run + partial “${CUT}”`);

    return s;
  },
  steps: [
    {
      title: "The daemon dies",
      text: "The partial in memory is gone. SQLite has every commit, and the partial at most a second old.",
      refs: ["pi.live: deferred commits"],
      hl: ["db"],
      apply(s) {
        s.off = ["daemon", "harness", "chord", "conv", "task"];
        s.view.gone = true;
        s.db.note = "file on disk: everything committed";
      },
    },
    {
      title: "Clients notice and exit",
      text: "Both print “Daemon disconnected.” and exit; Docker restarts them.",
      refs: ["client.ts: disconnected"],
      hl: ["cli", "tg"],
      apply(s) {
        s.off.push("cli", "tg");
        s.cli.on = false;
        s.cli.after = "Daemon disconnected.";
        s.tg.on = false;
        s.tg.typing = false;
      },
    },
    {
      title: "Restart: the cut answer is kept",
      text: "Before it listens, harness.resume() finds the running task, stores the partial SQLite had as an aborted pi.assistant entry, and puts the task to sleep for a short backoff.",
      refs: ["harness.resume()", "settings.retry"],
      hl: ["task", "conv", "db"],
      flow: [[["task>conv", "running task found", "call"]], [["conv>db", "commit", "commit"]]],
      apply(s) {
        s.off = ["cli", "tg"];
        s.view.gone = false;
        s.view.partial = "";
        s.view.retry = "backoff";
        s.db.note = "";
        entry(s, 18, "pi.assistant", CUT, `${CUT} (aborted)`);
        update(s.db.tasks, 16, "sleeping");
        doc(s, "pi.live", "run, retry: backoff");
      },
    },
    {
      title: "Clients come back",
      text: "Both get the current view. The CLI shows the cut answer. Telegram skips entries older than its start, so it never sends that one.",
      refs: ["telegram transcript.ts"],
      hl: ["cli", "tg"],
      flow: [
        [
          ["cli>chord", "connect", "call"],
          ["tg>chord", "connect", "call"],
        ],
        [
          ["chord>cli", "current view", "view"],
          ["chord>tg", "current view", "view"],
        ],
      ],
      apply(s) {
        s.off = [];
        s.cli.on = true;
        s.cli.lines = [
          { c: "me", t: "> hello" },
          { c: "", t: CUT },
        ];
        s.tg.on = true;
        s.tg.typing = true;
        s.tg.note = "#18 existed at start: not sent";
      },
    },
    {
      title: "The request is sent again",
      text: "After the backoff the same task runs: a fresh stream, and the answer lands in one commit on both screens. An answer that lands while Telegram is still down is never sent there (known gap).",
      refs: ["harness.resume()"],
      hl: ["anth", "cli", "tg"],
      flow: [
        [["task>anth", "stream request (retry)", "ext"]],
        [["anth>task", "answer", "ext"]],
        [["task>conv", "final message", "commit"]],
        [["conv>db", "commit", "commit"]],
        ...viewOps("append #19, clear"),
        [["tg>tgapi", "sendMessage", "ext"]],
      ],
      apply(s) {
        update(s.db.tasks, 16, "running");
        answered(s, 19, ANSWER, 16, 15);
        doc(s, "pi.live", "run: none");
        s.view.retry = "";
        s.view.run = false;
        shown(s, ANSWER);
        s.cli.status = "";
        s.tg.typing = false;
      },
    },
  ],
};
