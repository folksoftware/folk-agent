/** Terminal chat: input, keys, slash commands. */

import { type ChatReference, liveState, watchView } from "@folk-agent/core";
import type { Context } from "@folk-agent/link";
import type { ConversationView } from "@folk-agent/runtime";
import {
  Editor,
  Key,
  matchesKey,
  ProcessTerminal,
  Spacer,
  Text,
  TuiMainScreen,
} from "@folk-agent/tui";
import { editorTheme, style } from "./theme.ts";
import { createTranscript } from "./transcript.ts";

const HELP =
  "Enter sends. Ctrl+C aborts a run, clears the input, or exits. /reset clears context, /exit quits.";
const CONSUMED = { consume: true };

/** Runs the chat until the user exits or the daemon goes away. */
export async function runApp(
  chat: ChatReference,
  disconnected: Promise<void>,
  context: Context,
): Promise<"exit" | "disconnected"> {
  const tui = new TuiMainScreen(new ProcessTerminal());
  const transcript = createTranscript();
  const editor = new Editor(tui, editorTheme);
  const { promise: exited, resolve: resolveExit } = Promise.withResolvers<"exit">();
  let view: ConversationView;

  const exit = () => resolveExit("exit");
  const isBusy = () => liveState(view)?.run !== undefined;

  const show = (next: ConversationView) => {
    view = next;
    transcript.update(view);
    tui.requestRender();
  };

  // A consumed key does not trigger a render, so request one.
  const clearInput = () => {
    editor.setText("");
    tui.requestRender();
  };

  tui.addChild(new Text(style("dim")(HELP), 1, 0));
  tui.addChild(transcript.component);
  tui.addChild(new Spacer(1));
  tui.addChild(editor);
  tui.setFocus(editor);

  const stopWatching = await watchView(chat, show, context);

  // Submitting during a run queues the input as a follow-up; the watch shows it once placed.
  editor.onSubmit = (text) => {
    const input = text.trim();

    if (input === "/exit") {
      exit();

      return;
    }

    if (input === "/reset") {
      void chat.reset(context);

      return;
    }

    if (input === "") {
      return;
    }

    editor.addToHistory(input);
    void chat.submit({ text: input }, context);
  };

  // The terminal is in raw mode, so Ctrl+C and Ctrl+D arrive as keys, not signals.
  tui.addInputListener((data) => {
    if (matchesKey(data, Key.ctrl("c"))) {
      if (isBusy()) {
        void chat.abort(context);
      } else if (editor.getText() !== "") {
        clearInput();
      } else {
        exit();
      }

      return CONSUMED;
    }

    if (matchesKey(data, Key.ctrl("d")) && editor.getText() === "") {
      exit();

      return CONSUMED;
    }

    return undefined;
  });

  tui.start();

  const ended = await Promise.race([exited, disconnected.then(() => "disconnected" as const)]);

  await stopWatching();
  tui.stop();

  return ended;
}
