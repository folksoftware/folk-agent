/** The daemon-client link: Chord, re-exported until we write our own. */

export {
  ChordError,
  createHost,
  defineFacet,
  type Host,
  type HostError,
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
  type WebSocketLike,
  webSocketLink,
} from "@earendil-works/chord";
export { BACKGROUND_CONTEXT, type Context } from "@earendil-works/chord/context";
export type { Op } from "@earendil-works/chord/delta";
export type { JsonValue } from "@earendil-works/chord/json";
