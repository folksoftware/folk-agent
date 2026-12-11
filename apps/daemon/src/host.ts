/** Chord host serving Chat over the open agent. */

import { Chat, Daemon, logger, type Principal } from "@folk-agent/core";
import {
  type Context,
  createHost,
  defineFacet,
  type HostError,
  type JsonValue,
} from "@folk-agent/link";
import type { Conversation } from "@folk-agent/runtime";
import type { Agent } from "./agent.ts";
import { INPUT_ENTRY, NOTE_ENTRY } from "./entries.ts";
import { traceView } from "./trace.ts";

const log = logger("daemon");
const onError = (error: HostError) => console.error("chord:", error);

export async function createDaemonHost(
  { harness, conversation, digests }: Agent,
  context: Context,
) {
  const facet = defineFacet<Principal>((host) => {
    host.serve(Chat, ({ conversation: name }, _principal, self) => {
      // A factory is synchronous, so every member waits for the conversation itself.
      const opening = conversation(name, context);

      /** Logs the call, then runs it on the opened conversation. */
      const call = async (
        method: string,
        fields: object,
        use: (opened: Conversation) => Promise<unknown>,
      ) => {
        log.info("call", { method, conversation: name, ...fields });
        await use(await opening);

        return null;
      };

      const view = self.follow(async (observer, ctx) => {
        log.info("follow", { conversation: name });

        const { id } = await opening;

        return harness.observeConversation(id, traceView(name, observer), ctx);
      });

      return {
        view,
        submit: ({ text, origin }, ctx) =>
          call("submit", { text, origin }, (opened) => {
            const entry =
              origin === undefined ? undefined : { kind: INPUT_ENTRY, data: origin as JsonValue };

            return opened.submit({ type: "input", content: text, entry }, ctx);
          }),
        note: async (content, ctx) => {
          const message = { role: "user" as const, content, timestamp: Date.now() };
          const entry = { kind: NOTE_ENTRY, model: [message] };
          const done = await call("note", { text: content }, (opened) =>
            opened.submit({ type: "write", entry }, ctx),
          );

          digests.noted(name);

          return done;
        },
        abort: (ctx) => call("abort", {}, (opened) => opened.abort(ctx)),
        reset: (ctx) => call("reset", {}, (opened) => opened.reset(undefined, ctx)),
      };
    });
  });

  const host = createHost<Principal>({ address: Daemon(), principal: { kind: "daemon" }, onError });

  await host.load([{ name: "@folk-agent/daemon", facet }], context);

  return host;
}
