/** Scenario: a question answered with web_search, one tool round. */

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

const QUESTION = "Latest pi-durable version?";
const WEB_ANSWER = "The latest version is 1.10.0, published 2026-12-11.";

export const tools: Scenario = {
  id: "tools",
  name: "Tool call",
  intro: "A question newer than the model's training.",
  initial: base,
  steps: [
    {
      title: "You ask; the input is stored",
      text: "As in “One message”.",
      refs: ["app.ts: onSubmit", "pi-durable: submit"],
      hl: ["cli", "conv", "db"],
      flow: [
        [["cli>chord", "submit({ text })", "call"]],
        [["chord>conv", "submit(input)", "call"]],
        [["conv>db", "commit", "commit"]],
        ...viewOps("append #14, run"),
        [["tg>tgapi", "sendMessage (quote)", "ext"]],
      ],
      apply(s) {
        submitted(s, QUESTION);
        echoed(s, QUESTION);
      },
    },
    {
      title: "The prompt and the tools go first",
      text: "As in “One message”: the first request appends a pi.system entry with the date, the memory (core note, catalog), the instructions and the tools. Later ones only when they change.",
      refs: ["apps/daemon/src/extensions.ts", "web/tools.ts"],
      hl: ["task", "db"],
      flow: [
        [["conv>task", "context", "call"]],
        [["task>conv", "pi.system", "commit"]],
        [["conv>db", "commit", "commit"]],
      ],
      apply: (s) => prompted(s, 16, 17, "date, memory, instructions + web and memory tools"),
    },
    {
      title: "The model asks for a tool",
      text: "The answer is a web_search call. The generation task waits; a pi.tool task runs it, one per call, in parallel.",
      refs: ["pi-durable: pi.tool", "trace.ts: calls="],
      hl: ["anth", "task", "db"],
      flow: [
        [["task>anth", "stream request + tools", "ext"]],
        [["anth>task", "tool call: web_search", "ext"]],
        [["task>conv", "call", "commit"]],
        [["conv>db", "commit", "commit"]],
        ...viewOps("append #18 (no text)"),
      ],
      apply(s) {
        entry(s, 18, "pi.assistant", "→ web_search");
        update(s.db.tasks, 16, "waiting");
        s.db.tasks.push({ id: 19, kind: "pi.tool", text: "web_search: pending", v: 1 });
      },
    },
    {
      title: "The tool asks Exa",
      text: "One request to Exa's MCP endpoint. Search and page reading happen at Exa.",
      refs: ["web/exa.ts: callExa"],
      hl: ["task", "exa"],
      flow: [[["task>exa", "tools/call web_search_exa", "ext"]], [["exa>task", "results", "ext"]]],
      apply: (s) => update(s.db.tasks, 19, "web_search: running"),
    },
    {
      title: "Commit: the tool result",
      text: "A pi.tool-result entry. A failure is an error result the model explains; the run goes on.",
      refs: ["trace.ts: tool=, error=true"],
      hl: ["conv", "db"],
      flow: [
        [["task>conv", "result", "commit"]],
        [["conv>db", "commit", "commit"]],
        ...viewOps("append #20 (no text)"),
      ],
      apply(s) {
        entry(s, 20, "pi.tool-result", "web_search: results");
        update(s.db.tasks, 19, "web_search: terminal");
      },
    },
    {
      title: "Second request, with the result",
      text: "The waiting task ends; a new generation task sends the context with the result. The prompt did not change, so no pi.system entry.",
      refs: ["pi-durable: pi.generation"],
      hl: ["task", "anth"],
      flow: [
        [["conv>task", "context + result", "call"]],
        [["task>anth", "stream request", "ext"]],
        [["anth>task", '"The latest version"', "ext"]],
        [["task>conv", "partial", "commit"]],
        [["conv>chord", "ops", "view"]],
        [["chord>cli", "set partial", "view"]],
      ],
      apply(s) {
        update(s.db.tasks, 16, "terminal");
        s.db.tasks.push({ id: 21, kind: "pi.generation", text: "running", v: 2 });
        s.view.partial = "The latest version";
      },
    },
    {
      title: "Commit: the answer",
      text: "As in “One message”. The screens never show the tool round.",
      refs: ["cli transcript.ts", "telegram transcript.ts"],
      hl: ["cli", "tg", "db"],
      flow: [
        [["anth>task", "done", "ext"]],
        [["task>conv", "final message", "commit"]],
        [["conv>db", "commit", "commit"]],
        ...viewOps("append #22, clear"),
        [["tg>tgapi", "sendMessage", "ext"]],
      ],
      apply(s) {
        answered(s, 22, WEB_ANSWER, 21, 15);
        doc(s, "pi.live", "run: none");
        doc(s, "pi.usage", "tokens + cost, 2 requests");
        s.view.run = false;
        shown(s, WEB_ANSWER);
        s.cli.status = "";
        s.tg.typing = false;
      },
    },
    {
      title: "What stayed",
      text: "Five entries, three tasks. A web call cut off by a crash reruns: read-only, replay-safe.",
      refs: ["data/agent.sqlite"],
      hl: ["db"],
    },
  ],
};
