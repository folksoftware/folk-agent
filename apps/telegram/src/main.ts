/** Entry: connect to the daemon, run the Telegram bot until a signal or until the daemon goes away. */

import { once } from "node:events";
import { connectToDaemon, loadEnv, logger, ROOT_CONVERSATION } from "@folk-agent/core";
import { BACKGROUND_CONTEXT as context } from "@folk-agent/link";
import { createTelegramApi } from "./api.ts";
import { startBot } from "./bot.ts";
import { startTranscript } from "./transcript.ts";

const log = logger("telegram");
const DEFAULT_API_URL = "https://api.telegram.org";

loadEnv(new URL("../.env", import.meta.url));

const token = process.env.TELEGRAM_BOT_TOKEN;

if (token === undefined) {
  throw new Error("TELEGRAM_BOT_TOKEN is not set in apps/telegram/.env");
}

// Unset or empty means NaN, which no chat matches: the bot then only tells senders their ID.
const ownerId = Number(process.env.TELEGRAM_OWNER_ID || NaN);
const groupIds = (process.env.TELEGRAM_GROUP_IDS ?? "").split(",").filter(Boolean).map(Number);
const refusal = process.env.TELEGRAM_REFUSAL || undefined;
const hasOwner = !Number.isNaN(ownerId);

const api = createTelegramApi(token, process.env.TELEGRAM_API_URL ?? DEFAULT_API_URL);
// Fails fast on a bad token.
const me = await api.getMe();
const daemon = await connectToDaemon(context);

// The owner's private chat is a window onto the root conversation; every group has a conversation of its own.
const served = [
  ...(hasOwner ? [[ownerId, ROOT_CONVERSATION] as const] : []),
  ...groupIds.map((id) => [id, `telegram:${id}`] as const),
];
const opened = await Promise.all(
  served.map(async ([chatId, name]) => [chatId, await daemon.chat(name)] as const),
);
const chats = new Map(opened);
const stopTranscripts = await Promise.all(
  [...chats].map(([chatId, chat]) => startTranscript(api, chat, chatId, context)),
);
const stopBot = startBot(api, me, chats, ownerId, context, refusal);

log.info("started", {
  bot: me.username,
  owner: hasOwner ? "set" : "not set (TELEGRAM_OWNER_ID)",
  groups: groupIds.length,
});

const signalled = Promise.race([once(process, "SIGINT"), once(process, "SIGTERM")]);
const ended = await Promise.race([
  signalled.then(() => "signal" as const),
  daemon.disconnected.then(() => "disconnected" as const),
]);

stopBot();
await Promise.all(stopTranscripts.map((stop) => stop()));
await daemon.close();

if (ended === "disconnected") {
  console.error("Daemon disconnected.");
}

process.exit(ended === "disconnected" ? 1 : 0);
