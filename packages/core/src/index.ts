/** Core front door; apps import only this. */

export { Chat, type ChatReference, Daemon, type Principal, ROOT_CONVERSATION } from "./chat.ts";
export { connectToDaemon } from "./client.ts";
export { loadEnv } from "./env.ts";
export { logger } from "./log.ts";
export { failureText, messageText, thinkingText } from "./messages.ts";
export { DATA_DIR, DATABASE_FILE, SOCKET_FILE } from "./paths.ts";
export { liveState, watchView } from "./view.ts";
