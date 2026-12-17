/** Input side: long-polls the bot's updates and turns messages into Chat calls. */

import { type ChatReference, logger } from "@folk-agent/core";
import { ChordError, type Context } from "@folk-agent/link";
import { report, type TelegramApi, type TelegramUpdate } from "./api.ts";

type Message = NonNullable<TelegramUpdate["message"]>;

const log = logger("telegram");
const HELP = "Send a message to chat. /reset clears context, /stop aborts a run.";
const RETRY_DELAY_MS = 5000;
const WEBHOOK_ACTIVE =
  "This bot has a webhook, so another deployment gets its messages. If that one is gone, delete the webhook (Bot API deleteWebhook).";

/**
 * `chats` maps each served Telegram chat to its conversation. A private chat submits every message. A group notes
 * every message under its sender's name, and submits the ones that mention the bot or reply to it. Every submit has the
 * message's ID as origin: it marks the input as Telegram's, so it is not echoed, and a group answer replies to it.
 * Every submit and note carries the message as request ID, so a redelivered update is stored once. Returns the
 * function that stops polling. Answers come back through the transcripts, not from here.
 */
export function startBot(
  api: TelegramApi,
  me: { id: number; username: string },
  chats: Map<number, ChatReference>,
  ownerId: number,
  context: Context,
  /** Replaces the "Not authorized" reply, which names the ID to configure; the IDs are still in the `in` log line. */
  refusal?: string,
) {
  const stopping = new AbortController();
  const mention = `@${me.username.toLowerCase()}`;

  // Nothing awaits before `submit` or `note`, so messages reach the conversation in the order they arrived.
  async function handle({ message }: TelegramUpdate): Promise<unknown> {
    if (message?.from === undefined) {
      return;
    }

    const { from } = message;
    const chatId = message.chat.id;
    const isPrivate = message.chat.type === "private";
    const text = message.text?.trim();
    const addressed =
      isPrivate ||
      text?.toLowerCase().includes(mention) ||
      message.reply_to_message?.from?.id === me.id;
    const chat = chats.get(chatId);

    log.info("in", { chat: chatId, from: from.id, text });

    if (chat === undefined) {
      // Not served: say which ID to configure, but only when spoken to.
      return addressed ? api.sendText(chatId, refusalFor(message)) : undefined;
    }

    if (text === undefined) {
      return isPrivate ? api.sendText(chatId, "Text only for now.") : undefined;
    }

    if (text.startsWith("/")) {
      return command(chat, message, text);
    }

    const origin = { messageId: message.message_id };
    const requestId = `telegram:${chatId}:${message.message_id}`;

    if (isPrivate) {
      return chat.submit({ text, origin, requestId }, context);
    }

    const said = `${from.first_name}: ${text}`;

    return addressed
      ? chat.submit({ text: said, origin, requestId }, context)
      : chat.note({ text: said, requestId }, context);
  }

  function command(chat: ChatReference, message: Message, text: string) {
    const [name, target] = text.slice(1).toLowerCase().split("@");
    const isPrivate = message.chat.type === "private";
    const fromOwner = message.from?.id === ownerId;
    const ours = target === undefined || `@${target}` === mention;

    // In a group, commands are the owner's, and one aimed at another bot is not ours.
    if (!isPrivate && (!fromOwner || !ours)) {
      return undefined;
    }

    if (name === "stop") {
      return chat.abort(context);
    }

    if (name === "reset") {
      return chat.reset(context);
    }

    return isPrivate ? api.sendText(message.chat.id, HELP) : undefined;
  }

  function refusalFor(message: Message) {
    if (refusal !== undefined) {
      return refusal;
    }

    return message.chat.type === "private"
      ? `Not authorized. Your Telegram ID: ${message.from?.id}`
      : `Not authorized. This chat's ID: ${message.chat.id}`;
  }

  function poll(offset?: number) {
    api.getUpdates(offset, stopping.signal).then(
      async (updates) => {
        // The next poll confirms these to Telegram, so it waits until they are stored.
        const handled = await Promise.all(
          updates.map((update) => handle(update).then(() => true, confirmable)),
        );

        // The daemon went away mid-call: nothing is confirmed, and Telegram delivers these again after the restart.
        if (handled.includes(false)) {
          return;
        }

        const last = updates.at(-1);

        poll(last === undefined ? offset : last.update_id + 1);
      },
      (error) => {
        if (stopping.signal.aborted) {
          return;
        }

        // Another deployment gets this bot's messages through a webhook; retrying cannot change that.
        if (String(error).includes("webhook is active")) {
          throw new Error(WEBHOOK_ACTIVE);
        }

        // Offline, asleep, or Telegram is failing: keep trying.
        report(error);
        setTimeout(poll, RETRY_DELAY_MS, offset);
      },
    );
  }

  poll();

  return () => stopping.abort();
}

/** Logs a failed call. Its update is confirmed anyway, unless the daemon went away mid-call: it may not be stored. */
function confirmable(error: unknown) {
  report(error);

  return !(error instanceof ChordError && error.code === "unavailable");
}
