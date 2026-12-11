/** Unix socket listener: each WebSocket connection is a Chord link from the owner. */

import { once } from "node:events";
import { existsSync, unlinkSync } from "node:fs";
import { createServer } from "node:http";
import { connect } from "node:net";
import { logger, type Principal } from "@folk-agent/core";
import { type Context, type Host, type WebSocketLike, webSocketLink } from "@folk-agent/link";
import { WebSocketServer } from "ws";

const log = logger("daemon");
const OWNER: Principal = { kind: "owner" };
// Owner-only from creation: file permissions are the authentication.
const OWNER_ONLY_UMASK = 0o177;

/** Serves `host` on the socket at `path`; returns the function that stops it. */
export async function listen(host: Host<Principal>, path: string, context: Context) {
  const http = createServer();
  const sockets = new WebSocketServer({ server: http });

  sockets.on("connection", (socket) => {
    const link = webSocketLink(socket as unknown as WebSocketLike);

    host.accept(link, { principal: OWNER }, context);
    log.info("client connected", { clients: sockets.clients.size });

    socket.once("close", () => {
      log.info("client disconnected", { clients: sockets.clients.size });
    });
  });

  const umask = process.umask(OWNER_ONLY_UMASK);

  await new Promise<void>((resolve) => http.listen(path, resolve));
  process.umask(umask);

  return async () => {
    for (const socket of sockets.clients) {
      socket.terminate();
    }

    sockets.close();
    await new Promise((resolve) => http.close(resolve));
  };
}

/** Fails if a daemon is running; removes a socket left by one that died. Call before opening storage. */
export async function claimSocket(path: string) {
  if (!existsSync(path)) {
    return;
  }

  const probe = connect(path);
  const alive = await once(probe, "connect").then(
    () => true,
    () => false,
  );

  probe.destroy();

  if (alive) {
    throw new Error(`Daemon already running on ${path}`);
  }

  unlinkSync(path);
}
