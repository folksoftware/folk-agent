/** Output side: sends what happens in the conversation to its Telegram chat. */

import {
  type ChatReference,
  failureText,
  liveState,
  messageText,
  watchView,
} from "@folk-agent/core";
import type { Context } from "@folk-agent/link";
import type { ConversationView, EntryRecord } from "@folk-agent/runtime";
import { renderMarkdown } from "telegram-md-entities";
import { report, type TelegramApi } from "./api.ts";

type SendOptions = Parameters<TelegramApi["sendText"]>[2];
type Origin = { messageId?: number } | null | undefined;

const CLIENT = "telegram";
// Telegram shows the typing status for 5 s.
const TYPING_INTERVAL_MS = 4000;
// Model Markdown is CommonMark: `__x__` is bold, not Telegram's underline. The rule avoids the default em dashes.
const RENDER = { underline: false, hrText: "──────────" };

/**
 * Watches the conversation like the CLI does: sends every new answer, reset and failure, whichever interface caused
 * it, quotes what was typed in the CLI, and shows typing while a run works. Starts with what came after the last
 * delivery, so nothing is lost while the client is down. Returns the function that stops it.
 */
export async function startTranscript(
  api: TelegramApi,
  chat: ChatReference,
  chatId: number,
  context: Context,
) {
  const delivered = await chat.delivery({ client: CLIENT }, context);
  let handled = delivered;
  let failureSent = false;
  let typing: ReturnType<typeof setInterval> | undefined;
  let sending: Promise<unknown> = Promise.resolve();
  // The message an input came from, until something is sent in reply to it.
  let replyTo: number | undefined;

  // One at a time, so messages arrive in order; each marks what was handled so far as delivered.
  const send = (text: string, options?: SendOptions) => {
    const entry = handled;

    sending = sending
      .then(() => api.sendText(chatId, text, options))
      .then(() => chat.delivered({ client: CLIENT, entry }, context))
      .catch(report);
  };

  const takeReplyTo = () => {
    const taken = replyTo;

    replyTo = undefined;

    return taken;
  };

  const echo = (text: string) => {
    const quote = `cli: ${text}`;

    send(quote, { entities: [{ type: "blockquote", offset: 0, length: quote.length }] });
  };

  const showTyping = () => void api.sendTyping(chatId).catch(report);

  function setTyping(busy: boolean) {
    if (busy === (typing !== undefined)) {
      return;
    }

    clearInterval(typing);
    typing = undefined;

    if (!busy) {
      return;
    }

    showTyping();
    typing = setInterval(showTyping, TYPING_INTERVAL_MS);
  }

  function sendEntry(entry: EntryRecord) {
    const message = entry.model?.[0];
    const origin = entry.data as Origin;

    if (entry.kind === "pi.reset") {
      send("Context reset.");
    } else if (entry.kind === "pi.user" && message !== undefined) {
      // Telegram's own inputs carry an origin (`folk.input`); plain input came from the CLI.
      echo(messageText(message));
    }

    // Groups only (negative chat IDs): a private chat needs no quote of what was just said.
    if (chatId < 0 && typeof origin?.messageId === "number") {
      replyTo = origin.messageId;
    }

    const answer = message?.role === "assistant" ? messageText(message) : "";
    const { text, entities } = renderMarkdown(answer, RENDER);

    if (text === "") {
      return;
    }

    send(text, { entities, replyTo: takeReplyTo() });
  }

  async function catchUp() {
    let page = await chat.entries({ after: handled }, context);

    while (page.length > 0) {
      for (const entry of page) {
        handled = entry.id;

        if (!isCutOff(entry)) {
          sendEntry(entry);
        }
      }

      // oxlint-disable-next-line no-await-in-loop -- pages follow each other
      page = await chat.entries({ after: handled }, context);
    }
  }

  function update(view: ConversationView) {
    for (const entry of view.entries) {
      if (entry.id > handled) {
        handled = entry.id;
        sendEntry(entry);
      }
    }

    const live = liveState(view);
    const failure = live?.runFailure;

    setTyping(live?.run !== undefined);

    // The failure stays until the next run starts: send it once. One whose run began before the start counts as sent.
    if (failure === undefined) {
      failureSent = false;
    } else if (!failureSent && (failure.first ?? 0) > delivered) {
      failureSent = true;
      send(failureText(failure), { replyTo: takeReplyTo() });
    }
  }

  await catchUp();

  const stopWatching = await watchView(chat, update, context);

  return async () => {
    setTyping(false);
    await stopWatching();
  };
}

/** An answer a daemon restart cut off; its retry sends it whole. */
function isCutOff(entry: EntryRecord) {
  const message = entry.model?.[0];

  return message?.role === "assistant" && message.stopReason === "aborted";
}
