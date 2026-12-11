/** The daemon-client contract. */

import {
  hostKind,
  method,
  obj,
  opt,
  type Reference,
  remote,
  type Schema,
  str,
  unknown,
} from "@folk-agent/link";
import type { ConversationView } from "@folk-agent/runtime";

export const Daemon = hostKind("folk.daemon");

/** Who is on the other end of a link. */
export type Principal = { kind: "daemon" } | { kind: "owner" };

/** Shared by the CLI and the owner's Telegram chat. */
export const ROOT_CONVERSATION = "root";

export const Chat = remote("folk.chat", {
  version: 3,
  // One object per conversation; new names are created on first use.
  params: { conversation: str() },
  hostAddress: () => Daemon(),
  // Typed, not checked on the wire.
  state: { view: unknown() as Schema<ConversationView> },
  methods: {
    /** `origin` comes back as the input entry's `data`, for routing the answer. */
    submit: method(obj({ text: str(), origin: opt(unknown()) })),
    /** Seen by the model, not answered. */
    note: method(str()),
    abort: method(),
    reset: method(),
  },
});

export type ChatReference = Reference<typeof Chat>;
