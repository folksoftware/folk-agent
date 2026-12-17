/** Scenario: a Telegram message while an answer streams, queued and answered next. */

import {
  ANSWER,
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

export const busy: Scenario = {
  id: "busy",
  name: "Busy",
  intro: "An answer is streaming; you send another message from Telegram.",
  initial() {
    const s = base();

    submitted(s, "hello");
    echoed(s, "hello");
    prompted(s, 16, 17, "date, memory, instructions + tools");
    s.view.partial = "Hello! What can";

    return s;
  },
  steps: [
    {
      title: "Your Telegram message arrives",
      text: "Submitted with its Telegram message ID as origin and request ID.",
      refs: ["bot.ts"],
      hl: ["tg"],
      flow: [
        [["tgapi>tg", "update", "ext"]],
        [["tg>chord", "submit({ text, origin, requestId })", "call"]],
        [["chord>conv", "submit(input)", "call"]],
      ],
      apply(s) {
        s.tg.bubbles.push({ c: "me", t: "and in German?" });
      },
    },
    {
      title: "Busy: it waits in the inbox",
      text: "A run is working, so the input queues in pi.inbox.",
      refs: ['docs["pi.inbox"]'],
      hl: ["conv", "db"],
      flow: [[["conv>db", "commit", "commit"]], ...viewOps("inbox +1")],
      apply(s) {
        s.view.inbox.push("and in German?");
        s.db.submissions.push({ id: 18, kind: "input", text: "queued", v: 1 });
        doc(s, "pi.inbox", "1 follow-up");
      },
    },
    {
      title: "One commit: the answer and the next run",
      text: "The answer lands as in “One message”. The same commit places the follow-up as a folk.input entry and starts the next run. Telegram does not echo its own input.",
      refs: ["pi-durable: follow-ups"],
      hl: ["conv", "db", "cli", "tg"],
      flow: [
        [["task>conv", "final message", "commit"]],
        [["conv>db", "commit", "commit"]],
        ...viewOps("append #19, #20"),
        [["tg>tgapi", "sendMessage", "ext"]],
      ],
      apply(s) {
        answered(s, 19, ANSWER, 16, 15);
        shown(s, ANSWER);
        s.view.inbox = [];
        entry(s, 20, "folk.input", "and in German?", "and in German? {messageId}");
        update(s.db.submissions, 18, "placed");
        s.db.tasks.push({ id: 21, kind: "pi.generation", text: "pending", v: 1 });
        doc(s, "pi.inbox", "empty");
        s.cli.lines.push({ c: "me", t: "> and in German?" });
      },
    },
    {
      title: "The second answer",
      text: "Same path, without a new pi.system entry: the prompt did not change. In a group it would reply to the message that asked.",
      refs: ["telegram transcript.ts"],
      hl: ["anth", "tg"],
      flow: [
        [["task>anth", "stream request", "ext"]],
        [["anth>task", "answer", "ext"]],
        [["task>conv", "final message", "commit"]],
        [["conv>db", "commit", "commit"]],
        ...viewOps("append"),
        [["tg>tgapi", "sendMessage", "ext"]],
      ],
      apply(s) {
        const de = "Hallo! Was kann ich für dich tun?";

        update(s.db.tasks, 21, "running");
        answered(s, 22, de, 21, 18);
        s.view.run = false;
        shown(s, de);
        s.cli.status = "";
        s.tg.typing = false;
      },
    },
  ],
};
