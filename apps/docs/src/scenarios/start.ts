/** Scenario: the daemon starts, then both clients connect. */

import { base, doc, rootDocuments } from "../state.ts";
import type { Part, Scenario, State } from "../types.ts";

const turnOn = (s: State, ...parts: Part[]) => {
  s.off = s.off.filter((n) => !parts.includes(n));
};

export const start: Scenario = {
  id: "start",
  name: "Start",
  intro: "pnpm start:daemon, then both clients connect.",
  initial() {
    const s = base();

    s.off = ["daemon", "harness", "chord", "conv", "task", "anth", "exa", "db", "cli", "tg"];
    s.view.gone = true;
    s.db.closed = true;
    s.db.documents = [];
    s.cli.on = false;
    s.tg.on = false;

    return s;
  },
  steps: [
    {
      title: "Claim the socket",
      text: "If another daemon answers on data/agent.sock, this one exits; a stale socket is removed. SQLite has one writer.",
      refs: ["apps/daemon/src/main.ts", "socket.ts: claimSocket"],
      hl: ["chord"],
      apply: (s) => turnOn(s, "daemon"),
    },
    {
      title: "Register the model provider",
      text: "pi-ai gets the Anthropic provider and key. Nothing connects yet: each model call is its own request.",
      refs: ["agent.ts", "apps/daemon/.env"],
      hl: ["anth"],
      apply: (s) => turnOn(s, "anth"),
    },
    {
      title: "Open SQLite and the harness",
      text: "Storage, models, extensions (date, web tools, memory) and a scheduler. The root conversation is created with its documents and gets the code's model and instructions.",
      refs: ["agent.ts: openAgent", "Harness.open"],
      hl: ["db", "conv"],
      flow: [[["conv>db", "configure", "commit"]]],
      apply(s) {
        turnOn(s, "harness", "conv", "db", "exa");
        s.db.closed = false;
        s.db.documents = rootDocuments().filter((d) => d.kind !== "folk.names");
      },
    },
    {
      title: "Resume",
      text: "The scheduler starts and continues any task a previous process left unfinished.",
      refs: ["agent.ts", "harness.resume()"],
      hl: ["task"],
      apply: (s) => turnOn(s, "task"),
    },
    {
      title: "Serve Chat on the socket",
      text: "A Chord host serves Chat, one object per conversation, on a 0600 socket. The file permission is the auth.",
      refs: ["host.ts", "socket.ts: listen", "packages/core/src/chat.ts"],
      hl: ["chord"],
      apply(s) {
        turnOn(s, "chord");
        s.view.gone = false;
      },
    },
    {
      title: "The CLI connects and watches the view",
      text: "It links over the socket, gets Chat(root) and watches its view: the whole view first, then only changes.",
      refs: ["packages/core/src/client.ts", "apps/cli/src/app.ts"],
      hl: ["cli"],
      flow: [
        [["cli>chord", "connect", "call"]],
        [["chord>conv", "open root", "call"]],
        [["conv>chord", "view", "view"]],
        [["chord>cli", "current view", "view"]],
      ],
      apply(s) {
        turnOn(s, "cli");
        s.cli.on = true;
      },
    },
    {
      title: "The Telegram client connects",
      text: "It checks its token, watches one Chat per served chat, and long-polls Telegram. A group's conversation is created on first use and named in folk.names.",
      refs: ["apps/telegram/src/main.ts", "bot.ts", "transcript.ts"],
      hl: ["tg"],
      flow: [
        [["tg>tgapi", "getMe", "ext"]],
        [["tg>chord", "connect", "call"]],
        [["chord>tg", "current view", "view"]],
        [["tg>tgapi", "getUpdates (long poll)", "ext"]],
      ],
      apply(s) {
        turnOn(s, "tg");
        s.tg.on = true;
        doc(s, "folk.names", "telegram:-500 → #8", 7);
      },
    },
  ],
};
