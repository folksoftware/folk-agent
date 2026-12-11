/** Conversations by name: the root, and any other a client asks for, created on first use. */

import { ROOT_CONVERSATION } from "@folk-agent/core";
import type { Context } from "@folk-agent/link";
import {
  type AgentChange,
  type Conversation,
  type ConversationId,
  defineDoc,
  type Harness,
} from "@folk-agent/runtime";
import { nameConversation } from "./trace.ts";

/** Which conversation each name stands for. */
export const Names = defineDoc<{ ids: Record<string, ConversationId> }>({
  kind: "folk.names",
  version: 1,
  scope: "session",
  initial: () => ({ ids: {} }),
  // Small and rarely written: every write is a full copy.
  checkpointWhen: () => true,
});

/** Returns the function that opens a conversation by name, once per process. */
export function namedConversations(harness: Harness, agent: AgentChange) {
  const opened = new Map<string, Promise<Conversation>>();

  async function open(name: string, context: Context) {
    const conversation =
      name === ROOT_CONVERSATION
        ? await harness.root(context)
        : await named(harness, name, context);

    // A stored conversation keeps its old config; the code's wins.
    await conversation.configure(agent, context);
    nameConversation(conversation.id, name);

    return conversation;
  }

  return (name: string, context: Context) => {
    const existing = opened.get(name);

    if (existing) {
      return existing;
    }

    const opening = open(name, context);

    opened.set(name, opening);

    return opening;
  };
}

async function named(harness: Harness, name: string, context: Context) {
  // Looked up and created in one commit, so a name never gets two conversations.
  const id = await harness.commit(async (tx) => {
    const names = await tx.doc(Names);

    names.ids[name] ??= (await tx.createConversation({ ownership: { kind: "ownerless" } })).id;

    return names.ids[name];
  }, context);

  const conversation = await harness.conversation(id, context);

  if (conversation === undefined) {
    throw new Error(`Conversation "${name}" is missing from storage`);
  }

  return conversation;
}
