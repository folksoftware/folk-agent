/** Daemon entry: open the agent, serve it on the socket until SIGINT/SIGTERM. */

import { once } from "node:events";
import { loadEnv, logger, SOCKET_FILE } from "@folk-agent/core";
import { BACKGROUND_CONTEXT as context } from "@folk-agent/link";
import { openAgent } from "./agent.ts";
import { createDaemonHost } from "./host.ts";
import { claimSocket, listen } from "./socket.ts";

const log = logger("daemon");

await claimSocket(SOCKET_FILE);
loadEnv(new URL("../.env", import.meta.url));

const agent = await openAgent(context);
const host = await createDaemonHost(agent, context);
const close = await listen(host, SOCKET_FILE, context);

log.info("listening", { socket: SOCKET_FILE, model: agent.model });

// A storage error closes the harness; exit, so the supervisor reopens it from storage.
const failed = agent.harness.closed.then((end) => {
  if (end.kind === "failed") {
    throw end.error;
  }
});

await Promise.race([once(process, "SIGINT"), once(process, "SIGTERM"), failed]);
await close();
agent.digests.stop();
await host.close(context);
await agent.harness.close(context);
process.exit(0);
