/** How far each client has delivered a conversation, so a restarted client sends what it missed. */

import type { Context } from "@folk-agent/link";
import { type Conversation, defineDoc, type EntryId, type Harness } from "@folk-agent/runtime";

const PAGE_SIZE = 50;

/** The newest entry each client delivered. */
export const Delivery = defineDoc<{ upTo: Record<string, number> }>({
  kind: "folk.delivery",
  version: 1,
  scope: "conversation",
  history: "latest",
  fork: "initial",
  initial: () => ({ upTo: {} }),
  checkpointWhen: () => true,
});

/** A new client starts at the newest entry. */
export async function delivery(
  harness: Harness,
  conversation: Conversation,
  client: string,
  context: Context,
) {
  const newest = await conversation.entries({}, 1, undefined, context);
  const start = newest.items[0]?.id ?? 0;

  return harness.commit(async (tx) => {
    const doc = await tx.doc(Delivery, conversation.id);

    doc.upTo[client] ??= start;

    return doc.upTo[client];
  }, context);
}

export function markDelivered(
  harness: Harness,
  conversation: Conversation,
  client: string,
  entry: number,
  context: Context,
) {
  return harness.commit(async (tx) => {
    const doc = await tx.doc(Delivery, conversation.id);

    // Never back: a late call from a client that restarted.
    if (entry > (doc.upTo[client] ?? 0)) {
      doc.upTo[client] = entry;
    }
  }, context);
}

export async function entriesAfter(conversation: Conversation, after: number, context: Context) {
  const range = { minEntryId: (after + 1) as EntryId, order: "ascending" as const };
  const page = await conversation.entries(range, PAGE_SIZE, undefined, context);

  return page.items;
}
