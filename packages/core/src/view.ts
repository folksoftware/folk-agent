/** Watching a conversation's view, as every client does. */

import type { Context } from "@folk-agent/link";
import type { ConversationView, LiveState } from "@folk-agent/runtime";
import type { ChatReference } from "./chat.ts";

/** Calls `show` with the current view, then on every change. Returns the function that stops watching. */
export async function watchView(
  chat: ChatReference,
  show: (view: ConversationView) => void,
  context: Context,
) {
  const watch = await chat.view.watch(context);

  show(watch.value);
  watch.start(async (update) => {
    if (update.kind === "value") {
      show(update.value);
    }
  });

  return () => watch.stop();
}

/** `pi.live`: `run` while busy, the partial answer, why the last run went unanswered. */
export const liveState = (view: ConversationView) => view.docs["pi.live"] as LiveState | undefined;
