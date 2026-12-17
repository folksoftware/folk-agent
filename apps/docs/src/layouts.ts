/** Where the diagram's parts and wires sit: wide, left to right, and tall, top to bottom for phones. */

import type { BoxId, NodeId } from "./types.ts";

type Rect = { x: number; y: number; w: number; h: number };

export type WireId =
  | "cli-chord"
  | "tg-chord"
  | "chord-conv"
  | "conv-db"
  | "task-conv"
  | "task-anth"
  | "task-exa"
  | "tg-tgapi";

export type Layout = {
  width: number;
  height: number;
  nodes: Record<NodeId, Rect>;
  /** `bottom` puts the label under the contents, out of the wires' way. */
  boxes: Record<BoxId, Rect & { bottom?: boolean }>;
  /** Paths by `from-to`; a packet from `to` to `from` runs backwards. */
  wires: Record<WireId, string>;
};

export const WIDE: Layout = {
  width: 1000,
  height: 500,
  nodes: {
    cli: { x: 20, y: 30, w: 180, h: 80 },
    tg: { x: 20, y: 250, w: 180, h: 80 },
    tgapi: { x: 20, y: 400, w: 180, h: 70 },
    chord: { x: 270, y: 120, w: 170, h: 170 },
    conv: { x: 520, y: 60, w: 230, h: 110 },
    task: { x: 520, y: 215, w: 230, h: 100 },
    anth: { x: 830, y: 215, w: 150, h: 100 },
    exa: { x: 830, y: 360, w: 150, h: 80 },
    db: { x: 520, y: 395, w: 230, h: 80 },
  },
  boxes: {
    daemon: { x: 255, y: 10, w: 535, h: 480 },
    harness: { x: 505, y: 30, w: 260, h: 300 },
  },
  wires: {
    "cli-chord": "M200,70 C240,70 230,160 270,160",
    "tg-chord": "M200,290 C240,290 230,250 270,250",
    "chord-conv": "M440,175 C480,175 480,115 520,115",
    "conv-db": "M520,150 C470,150 470,435 520,435",
    "task-conv": "M635,215 L635,170",
    "task-anth": "M750,265 L830,265",
    "task-exa": "M750,300 C790,300 790,400 830,400",
    "tg-tgapi": "M110,330 L110,400",
  },
};

export const TALL: Layout = {
  width: 450,
  height: 501,
  nodes: {
    tgapi: { x: 245, y: 10, w: 195, h: 56 },
    cli: { x: 10, y: 96, w: 195, h: 60 },
    tg: { x: 245, y: 96, w: 195, h: 60 },
    chord: { x: 20, y: 196, w: 140, h: 96 },
    db: { x: 20, y: 329, w: 140, h: 56 },
    conv: { x: 200, y: 219, w: 220, h: 60 },
    task: { x: 200, y: 311, w: 220, h: 60 },
    anth: { x: 200, y: 435, w: 140, h: 56 },
    exa: { x: 350, y: 435, w: 90, h: 56 },
  },
  boxes: {
    daemon: { x: 10, y: 176, w: 430, h: 239, bottom: true },
    harness: { x: 185, y: 191, w: 245, h: 194 },
  },
  wires: {
    "cli-chord": "M90,156 L90,196",
    "tg-chord": "M290,156 C290,180 140,172 140,196",
    "chord-conv": "M160,244 C180,244 180,249 200,249",
    "conv-db": "M200,268 C175,268 185,357 160,357",
    "task-conv": "M310,311 L310,279",
    "task-anth": "M270,371 L270,435",
    "task-exa": "M395,371 L395,435",
    "tg-tgapi": "M342,96 L342,66",
  },
};
