/** Our entry kinds, stored in SQLite next to pi-durable's. */

/** A message the model reads but doesn't answer */
export const NOTE_ENTRY = "folk.note";
/** A client's message with its origin kept as data, to route the reply. */
export const INPUT_ENTRY = "folk.input";
