/** The system diagram: parts, wires, and labeled packets that travel along the wires. */

import { byId } from "./dom.ts";
import type { NodeId, Packet, Part } from "./types.ts";

type Rect = { x: number; y: number; w: number; h: number };

const NODES: Record<NodeId, Rect & { title: string; sub: string[] }> = {
  cli: { x: 20, y: 30, w: 180, h: 80, title: "CLI", sub: ["apps/cli · pi-tui"] },
  tg: { x: 20, y: 250, w: 180, h: 80, title: "Telegram client", sub: ["apps/telegram"] },
  tgapi: { x: 20, y: 400, w: 180, h: 70, title: "Telegram Bot API", sub: ["api.telegram.org"] },
  chord: {
    x: 270,
    y: 120,
    w: 170,
    h: 170,
    title: "Socket + Chord",
    sub: ["data/agent.sock", "Chat(root)", "Chat(telegram:…)"],
  },
  conv: { x: 520, y: 60, w: 230, h: 110, title: "Conversation root", sub: ["entries + documents"] },
  task: {
    x: 520,
    y: 215,
    w: 230,
    h: 100,
    title: "Scheduler",
    sub: ["pi.generation, pi.tool tasks"],
  },
  anth: { x: 830, y: 215, w: 150, h: 100, title: "Anthropic API", sub: ["via pi-ai"] },
  exa: { x: 830, y: 360, w: 150, h: 80, title: "Exa", sub: ["web tools"] },
  db: { x: 520, y: 395, w: 230, h: 80, title: "SQLite", sub: ["data/agent.sqlite"] },
};

const BOXES: Record<"daemon" | "harness", Rect & { label: string }> = {
  daemon: { x: 255, y: 10, w: 535, h: 480, label: "daemon process · apps/daemon" },
  harness: { x: 505, y: 30, w: 260, h: 300, label: "Harness · pi-durable" },
};

/** Paths by `from-to`; a packet from `to` to `from` runs backwards. */
const WIRES: Record<string, string> = {
  "cli-chord": "M200,70 C240,70 230,160 270,160",
  "tg-chord": "M200,290 C240,290 230,250 270,250",
  "chord-conv": "M440,175 C480,175 480,115 520,115",
  "conv-db": "M520,150 C470,150 470,435 520,435",
  "task-conv": "M635,215 L635,170",
  "task-anth": "M750,265 L830,265",
  "task-exa": "M750,300 C790,300 790,400 830,400",
  "tg-tgapi": "M110,330 L110,400",
};

const PARTS = [...Object.keys(NODES), ...Object.keys(BOXES)] as Part[];

function svg(name: string, attrs: Record<string, string | number>, parent: Element): SVGElement {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);

  for (const [key, value] of Object.entries(attrs)) {
    node.setAttribute(key, String(value));
  }

  parent.appendChild(node);

  return node;
}

export function drawScene() {
  const wires = byId<SVGGElement>("wires");
  const nodes = byId<SVGGElement>("nodes");

  for (const [id, box] of Object.entries(BOXES)) {
    const g = svg("g", { class: "box", id: `n-${id}` }, nodes);

    svg("rect", { x: box.x, y: box.y, width: box.w, height: box.h, rx: 12 }, g);
    svg("text", { x: box.x + 12, y: box.y + 18 }, g).textContent = box.label;
  }

  for (const [id, d] of Object.entries(WIRES)) {
    svg("path", { d, class: "wire", id: `w-${id}` }, wires);
  }

  for (const [id, node] of Object.entries(NODES)) {
    const g = svg("g", { class: "node", id: `n-${id}` }, nodes);

    svg("rect", { x: node.x, y: node.y, width: node.w, height: node.h, rx: 8 }, g);
    svg("text", { x: node.x + 12, y: node.y + 24 }, g).textContent = node.title;
    node.sub.forEach((line, i) => {
      svg("text", { x: node.x + 12, y: node.y + 44 + i * 18, class: "sub" }, g).textContent = line;
    });
  }
}

/** Dims the parts that are off and highlights the step's parts. */
export function markParts(off: readonly Part[], hl: readonly Part[]) {
  for (const id of PARTS) {
    const g = byId<SVGGElement>(`n-${id}`);

    g.classList.toggle("off", off.includes(id));
    g.classList.toggle("hl", hl.includes(id));
  }
}

export const clearPackets = () => byId<SVGGElement>("packets").replaceChildren();

/** Moves a labeled dot along its wire. Resolves `false` when `current()` turned false on the way. */
export function send(
  [route, label, kind]: Packet,
  duration: number,
  current: () => boolean,
): Promise<boolean> {
  const [from, to] = route.split(">");
  const forward = `${from}-${to}` in WIRES;
  const path = byId<SVGPathElement>(forward ? `w-${from}-${to}` : `w-${to}-${from}`);
  const length = path.getTotalLength();
  const color = getComputedStyle(document.documentElement).getPropertyValue(`--${kind}`).trim();
  const g = svg("g", { class: "packet" }, byId("packets"));

  svg("circle", { r: 6, fill: color }, g);
  const width = label.length * 7.2 + 16;

  svg("rect", { x: -width / 2, y: -30, width, height: 20, rx: 6, stroke: color }, g);
  svg("text", { x: 0, y: -16, "text-anchor": "middle", fill: color }, g).textContent = label;
  path.classList.add("active");
  const start = performance.now();

  return new Promise((resolve) => {
    function frame(now: number) {
      const t = Math.min(1, (now - start) / duration);
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const point = path.getPointAtLength(length * (forward ? eased : 1 - eased));

      g.setAttribute("transform", `translate(${point.x},${point.y})`);

      if (t < 1 && current()) {
        requestAnimationFrame(frame);
      } else {
        g.remove();
        path.classList.remove("active");
        resolve(current());
      }
    }

    requestAnimationFrame(frame);
  });
}
