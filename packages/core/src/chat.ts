/** The daemon-client contract. */

import {
  hostKind,
  int,
  method,
  obj,
  opt,
  type Reference,
  remote,
  type Schema,
  str,
  unknown,
} from "@folk-agent/link";
import type { ConversationView, EntryRecord } from "@folk-agent/runtime";

export const Daemon = hostKind("folk.daemon");

/** Who is on the other end of a link. */
export type Principal = { kind: "daemon" } | { kind: "owner" };

/** Shared by the CLI and the owner's Telegram chat. */
export const ROOT_CONVERSATION = "root";

export const Chat = remote("folk.chat", {
  version: 5,
  // One object per conversation; new names are created on first use.
  params: { conversation: str() },
  hostAddress: () => Daemon(),
  // Typed, not checked on the wire.
  state: { view: unknown() as Schema<ConversationView> },
  methods: {
    /**
     * `origin` comes back as the input entry's `data`, for routing the answer. A `requestId` the conversation has
     * seen is not submitted again, so a client can retry.
     */
    submit: method(obj({ text: str(), origin: opt(unknown()), requestId: opt(str()) })),
    /** Seen by the model, not answered. `requestId` as in `submit`. */
    note: method(obj({ text: str(), requestId: opt(str()) })),
    abort: method(),
    reset: method(),
    /** The newest entry `client` delivered; a new client starts at the newest entry. */
    delivery: method(obj({ client: str() }), int()),
    delivered: method(obj({ client: str(), entry: int() })),
    /** A page of entries after `after`, oldest first. */
    entries: method(obj({ after: int() }), unknown() as Schema<readonly EntryRecord[]>),
  },
});

export type ChatReference = Reference<typeof Chat>;
