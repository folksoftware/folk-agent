/** How a client reaches the daemon: connects to its socket and holds Chat objects. */

import { once } from "node:events";
import {
  type Context,
  createHost,
  type HostError,
  type WebSocketLike,
  webSocketLink,
} from "@folk-agent/link";
import { WebSocket } from "ws";
import { Chat, type Principal, ROOT_CONVERSATION } from "./chat.ts";
import { SOCKET_FILE } from "./paths.ts";

const onError = (error: HostError) => console.error("chord:", error);

export async function connectToDaemon(context: Context) {
  const socket = new WebSocket(`ws+unix:${SOCKET_FILE}`);

  await once(socket, "open").catch(() => {
    throw new Error(`No daemon on ${SOCKET_FILE}. Start it: pnpm start:daemon`);
  });

  const disconnected = once(socket, "close").then(() => undefined);
  const host = createHost<Principal>({ onError });

  await host.load([], context);

  const chat = (conversation = ROOT_CONVERSATION) => host.get(Chat, { conversation }, context);
  const close = () => host.close(context);
  const channel = webSocketLink(socket as unknown as WebSocketLike);

  host.connect(channel, { principal: { kind: "daemon" } }, context);

  return { chat, disconnected, close };
}
