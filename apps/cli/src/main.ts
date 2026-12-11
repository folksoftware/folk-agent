/** Entry: connect to the daemon, run the chat until exit or disconnect. */

import { connectToDaemon } from "@folk-agent/core";
import { BACKGROUND_CONTEXT as context } from "@folk-agent/link";
import { runApp } from "./app.ts";

const daemon = await connectToDaemon(context);
const chat = await daemon.chat();
const ended = await runApp(chat, daemon.disconnected, context);

await daemon.close();

if (ended === "disconnected") {
  console.error("Daemon disconnected.");
  process.exitCode = 1;
}
