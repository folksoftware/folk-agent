/** Telegram Bot API over fetch: only the methods and fields the bot uses. */

import { logger } from "@folk-agent/core";
import { type MessageEntity, type RenderedMessage, splitMessage } from "telegram-md-entities";

export type TelegramApi = ReturnType<typeof createTelegramApi>;

export type TelegramUpdate = {
  update_id: number;
  message?: {
    message_id: number;
    chat: { id: number; type: "private" | "group" | "supergroup" | "channel" };
    from?: { id: number; first_name: string };
    text?: string;
    reply_to_message?: { from?: { id: number } };
  };
};

/** The parameters the bot sends that the log shows; the rest pass through. */
type Params = {
  chat_id?: number;
  text?: string;
  entities?: unknown[];
  reply_parameters?: { message_id: number };
  [key: string]: unknown;
};

type Reply<T> = { ok: boolean; result: T; description?: string };
type TextOptions = { entities?: MessageEntity[]; replyTo?: number };

const log = logger("telegram");
const LONG_POLL_SECONDS = 50;
const HEADERS = { "content-type": "application/json" };

export function createTelegramApi(token: string, baseUrl: string) {
  async function call<T>(method: string, params: Params, signal?: AbortSignal): Promise<T> {
    // Sent messages are what the steps describe; polls and typing repeat, so they are debug.
    const write = method === "sendMessage" ? log.info : log.debug;

    write("api", {
      method,
      chat: params.chat_id,
      text: params.text,
      entities: params.entities?.length,
      replyTo: params.reply_parameters?.message_id,
    });

    const url = `${baseUrl}/bot${token}/${method}`;
    const response = await fetch(url, {
      method: "POST",
      headers: HEADERS,
      body: JSON.stringify(params),
      signal,
    });
    const reply = (await response.json()) as Reply<T>;

    if (!reply.ok) {
      throw new Error(`Telegram ${method}: ${reply.description}`);
    }

    return reply.result;
  }

  /** A formatted message Telegram rejects is sent again as plain text. */
  function sendMessage(chatId: number, { text, entities }: RenderedMessage, replyTo?: number) {
    // Still sent when the message replied to is gone.
    const reply_parameters =
      replyTo === undefined
        ? undefined
        : { message_id: replyTo, allow_sending_without_reply: true };
    const plain = () => call("sendMessage", { chat_id: chatId, text, reply_parameters });

    if (entities.length === 0) {
      return plain();
    }

    const formatted = call("sendMessage", { chat_id: chatId, text, entities, reply_parameters });

    return formatted.catch((error) => {
      report(error);

      return plain();
    });
  }

  return {
    getMe: () => call<{ id: number; username: string }>("getMe", {}),

    /** Long-polls. Passing `offset` confirms every update before it. */
    getUpdates: (offset: number | undefined, signal: AbortSignal) => {
      const params = { offset, timeout: LONG_POLL_SECONDS, allowed_updates: ["message"] };

      return call<TelegramUpdate[]>("getUpdates", params, signal);
    },

    sendTyping: (chatId: number) => call("sendChatAction", { chat_id: chatId, action: "typing" }),

    /** Split into as many messages as Telegram's limits need, sent in order; the first replies to `replyTo`. */
    sendText: async (
      chatId: number,
      text: string,
      { entities = [], replyTo }: TextOptions = {},
    ) => {
      const parts = splitMessage({ text, entities });

      for (const [index, part] of parts.entries()) {
        // oxlint-disable-next-line no-await-in-loop -- parts go out in order
        await sendMessage(chatId, part, index === 0 ? replyTo : undefined);
      }
    },
  };
}

/** For calls nobody waits on. Logs the message only: a fetch failure repeats while offline. */
export function report(error: unknown) {
  console.error(error instanceof Error ? error.message : error);
}
