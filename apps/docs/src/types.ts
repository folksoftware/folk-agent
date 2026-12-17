/** Shapes of the walkthrough: diagram parts, what the panels show, scenarios and their steps. */

export type NodeId = "cli" | "tg" | "tgapi" | "chord" | "conv" | "task" | "anth" | "exa" | "db";
/** The boxes drawn around nodes. */
export type BoxId = "daemon" | "harness";
/** A node, or one of the boxes. */
export type Part = NodeId | BoxId;
export type Route = `${NodeId}>${NodeId}`;
/** A packet's color: a method call, a commit, a view change, or traffic with the outside world. */
export type Kind = "call" | "commit" | "view" | "ext";
export type Packet = readonly [route: Route, label: string, kind: Kind];

/** A stored record: entry, task, submission or document (`v` is its revision). */
export type Row = { id: number; kind: string; text: string; v: number };
export type Line = { c: string; t: string };

export type State = {
  off: Part[];
  view: {
    entries: Omit<Row, "v">[];
    run: boolean;
    partial: string;
    inbox: string[];
    failure: string;
    retry: string;
    gone: boolean;
  };
  db: {
    entries: Row[];
    tasks: Row[];
    submissions: Row[];
    documents: Row[];
    note: string;
    closed: boolean;
  };
  cli: { on: boolean; lines: Line[]; status: string; input: string; after?: string };
  tg: { on: boolean; bubbles: Line[]; typing: boolean; note: string };
};

export type Step = {
  title: string;
  text: string;
  refs?: string[];
  hl?: Part[];
  /** Groups play one after another; the packets of one group travel at once. */
  flow?: Packet[][];
  apply?: (s: State) => void;
};

export type Scenario = {
  id: string;
  name: string;
  intro: string;
  initial: () => State;
  steps: Step[];
};
