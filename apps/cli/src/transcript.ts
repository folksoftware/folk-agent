/** Renders conversation state as pi-tui components. */

import { failureText, liveState, messageText, thinkingText } from "@folk-agent/core";
import type {
  ConversationView,
  EntryId,
  EntryRecord,
  InboxState,
  LiveState,
} from "@folk-agent/runtime";
import { type Component, Container, Markdown, Spacer, Text } from "@folk-agent/tui";
import { markdownTheme, style } from "./theme.ts";

const THINKING_STYLE = { color: style("dim"), italic: true };

/**
 * Draws the conversation from its watched state. Entries never change once committed, so each becomes a component
 * once. Only the part below them changes: the answer being generated (its thinking dimmed, then its text), the run
 * status, and inputs queued behind the run.
 */
export function createTranscript() {
  const entries = new Container();
  const shown = new Set<EntryId>();
  const partialThinking = new Markdown("", 1, 0, markdownTheme, THINKING_STYLE);
  const partialAnswer = new Markdown("", 1, 0, markdownTheme);
  const status = new Text("", 1, 0);
  const queued = new Text("", 1, 0);
  const component = new Container();

  component.addChild(entries);
  component.addChild(partialThinking);
  component.addChild(partialAnswer);
  component.addChild(status);
  component.addChild(queued);

  function update(view: ConversationView) {
    for (const entry of view.entries) {
      if (shown.has(entry.id)) {
        continue;
      }

      shown.add(entry.id);

      const rendered = renderEntry(entry);

      if (rendered === undefined) {
        continue;
      }

      entries.addChild(new Spacer(1));
      entries.addChild(rendered);
    }

    const live = liveState(view);
    const partial = live?.generation?.message;
    const inbox = view.docs["pi.inbox"] as InboxState | undefined;

    partialThinking.setText(partial ? thinkingText(partial) : "");
    partialAnswer.setText(partial ? messageText(partial) : "");
    status.setText(statusLine(live));
    queued.setText(queuedLines(inbox));
  }

  return { component, update };
}

function renderEntry(entry: EntryRecord): Component | undefined {
  if (entry.kind === "pi.reset") {
    return new Text(style("dim")("--- context reset ---"), 1, 0);
  }

  const message = entry.model?.[0];
  const text = message ? messageText(message) : "";

  if (message === undefined || text === "") {
    return undefined;
  }

  if (message.role === "user") {
    return new Text(style("bold")(`> ${text}`), 1, 0);
  }

  return new Markdown(text, 1, 0, markdownTheme);
}

function statusLine(live: LiveState | undefined): string {
  if (live?.run !== undefined) {
    return style("dim")("working... (Ctrl+C aborts)");
  }

  const failure = live?.runFailure;

  return failure === undefined ? "" : style("red")(failureText(failure));
}

/** Inputs waiting behind the run; writes (notes) are not shown. */
function queuedLines(inbox: InboxState | undefined): string {
  const inputs = (inbox?.items ?? []).filter((item) => item.mode !== "write");

  return inputs
    .map((item) => (typeof item.content === "string" ? item.content : "[message]"))
    .map((text) => style("dim")(`queued: ${text}`))
    .join("\n");
}
