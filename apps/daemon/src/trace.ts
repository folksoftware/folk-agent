/** Logs what the harness stores and what its views send: every step of a message, one line each. */

import { logger, messageText, thinkingText } from "@folk-agent/core";
import type { Op } from "@folk-agent/link";
import type {
  CommitChange,
  ConversationId,
  ConversationView,
  EntryRecord,
  Harness,
  InboxState,
  LiveState,
  Observer,
} from "@folk-agent/runtime";

type Fields = Record<string, unknown>;

const log = logger("daemon");

/** Names of the conversations opened so far, so commit lines say `root`, not an ID. */
const names = new Map<ConversationId, string>();

export function nameConversation(id: ConversationId, name: string) {
  names.set(id, name);
}

/** One line per stored change, tagged with the commit's seq; commits storing only the streamed partial are debug. */
export function traceCommits(harness: Harness) {
  harness.observeCommits({
    advance({ seq, changes }) {
      const partialOnly = changes.every(
        (change) => change.type === "document" && change.record.kind === "pi.live",
      );
      const write = partialOnly ? log.debug : log.info;

      for (const change of changes) {
        write("commit", { seq, ...describe(change) });
      }
    },
    end: () => undefined,
  });
}

/** An observer of a conversation's view that logs each change, then passes it on. */
export function traceView(
  name: string,
  observer: Observer<ConversationView>,
): Observer<ConversationView> {
  return {
    advance(call, context) {
      const ops = call.kind === "value" ? summarize(call.ops) : call.kind;

      log.debug("view", { conversation: name, ops });
      observer.advance(call, context);
    },
    end: (end) => observer.end(end),
  };
}

function nameOf(id: ConversationId | undefined) {
  return id === undefined ? undefined : (names.get(id) ?? id);
}

function describe(change: CommitChange): Fields {
  if (change.type === "entry") {
    return describeEntry(change.value);
  }

  if (change.type === "task") {
    const { id, kind, state } = change.value;

    return { task: id, kind, status: state.status };
  }

  if (change.type === "submission") {
    const record = change.value;
    const reason = "reason" in record ? record.reason : undefined;

    return { submission: record.id, type: record.type, status: record.status, reason };
  }

  if (change.type === "conversation") {
    return { conversation: change.value.id, created: true };
  }

  if (change.type === "document.copy") {
    return { doc: change.record.kind, conversation: nameOf(change.conversationId), copied: true };
  }

  if (change.kind === "retire") {
    return { doc: change.record.kind, retired: true };
  }

  const { record, conversationId, value } = change;

  return {
    doc: record.kind,
    conversation: nameOf(conversationId),
    ...docState(record.kind, value),
  };
}

function describeEntry({ id, kind, conversationId, model }: EntryRecord): Fields {
  const message = model?.[0];
  const base = { entry: id, kind, conversation: nameOf(conversationId) };

  if (message?.role === "toolResult") {
    return { ...base, tool: message.toolName, error: message.isError || undefined };
  }

  if (message?.role !== "assistant") {
    return { ...base, text: message ? messageText(message) : undefined };
  }

  const calls = message.content.flatMap((block) => (block.type === "toolCall" ? [block.name] : []));
  const { input, output } = message.usage;

  return {
    ...base,
    text: messageText(message),
    calls: calls.length > 0 ? calls.join(",") : undefined,
    tokens: `${input}/${output}`,
  };
}

/** The parts of the documents the steps talk about. */
function docState(kind: string, value: Fields): Fields {
  if (kind === "pi.inbox") {
    return { queued: (value as InboxState).items?.length ?? 0 };
  }

  if (kind === "folk.memory") {
    return { notes: Object.keys(value.notes as object).join(",") || "none" };
  }

  if (kind === "folk.delivery") {
    return { upTo: value.upTo };
  }

  if (kind !== "pi.live") {
    return {};
  }

  const { run, generation, runFailure } = value as LiveState;
  const message = generation?.message;
  const partial = message
    ? `${messageText(message).length} text, ${thinkingText(message).length} thinking`
    : undefined;

  return {
    run: run === undefined ? "none" : "running",
    partial,
    retry: generation?.retry === undefined ? undefined : "backoff",
    failure: runFailure?.reason,
  };
}

/** Each op as its kind and the first segments of its path, once: ["p entries", "s docs/pi.live/run"]. */
function summarize(ops: readonly Op[]): string[] {
  const parts = ops.map((op) => {
    if (op[0] === "r") {
      return "replace";
    }

    const path = (op[1] as readonly unknown[]).slice(0, 3).join("/");

    return `${op[0]} ${path}`;
  });

  return [...new Set(parts)];
}
