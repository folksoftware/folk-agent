/** The system diagram: parts, wires, and labeled packets that travel along the wires. */

import { byId } from "./dom.ts";
import { TALL, WIDE } from "./layouts.ts";
import type { BoxId, NodeId, Packet, Part } from "./types.ts";

const NODES: Record<NodeId, { title: string; sub: string[] }> = {
  cli: { title: "CLI", sub: ["apps/cli · pi-tui"] },
  tg: { title: "Telegram client", sub: ["apps/telegram"] },
  tgapi: { title: "Telegram Bot API", sub: ["api.telegram.org"] },
  chord: { title: "Socket + Chord", sub: ["data/agent.sock", "Chat(root)", "Chat(telegram:…)"] },
  conv: { title: "Conversation root", sub: ["entries + documents"] },
  task: { title: "Scheduler", sub: ["pi.generation, pi.tool tasks"] },
  anth: { title: "Anthropic API", sub: ["via pi-ai"] },
  exa: { title: "Exa", sub: ["web tools"] },
  db: { title: "SQLite", sub: ["data/agent.sqlite"] },
};

const BOXES: Record<BoxId, string> = {
  daemon: "daemon process · apps/daemon",
  harness: "Harness · pi-durable",
};

const PARTS = [...Object.keys(NODES), ...Object.keys(BOXES)] as Part[];
// Phones, as in style.css: the wide layout's text would be a few pixels high there.
const PHONE = matchMedia("(max-width: 600px)");

function set(element: Element, attrs: Record<string, string | number>) {
  for (const [key, value] of Object.entries(attrs)) {
    element.setAttribute(key, String(value));
  }
}

function svg(name: string, attrs: Record<string, string | number>, parent: Element): SVGElement {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);

  set(node, attrs);
  parent.appendChild(node);

  return node;
}

/** Draws the parts once; `place` moves them whenever the phone layout starts or stops applying. */
export function drawScene() {
  const wires = byId<SVGGElement>("wires");
  const nodes = byId<SVGGElement>("nodes");

  for (const [id, label] of Object.entries(BOXES)) {
    const g = svg("g", { class: "box", id: `n-${id}` }, nodes);

    svg("rect", { rx: 12 }, g);
    svg("text", {}, g).textContent = label;
  }

  for (const id of Object.keys(WIDE.wires)) {
    svg("path", { class: "wire", id: `w-${id}` }, wires);
  }

  for (const [id, node] of Object.entries(NODES)) {
    const g = svg("g", { class: "node", id: `n-${id}` }, nodes);

    svg("rect", { rx: 8 }, g);
    svg("text", {}, g).textContent = node.title;

    for (const line of node.sub) {
      svg("text", { class: "sub" }, g).textContent = line;
    }
  }

  place();
  PHONE.addEventListener("change", place);
}

function place() {
  const layout = PHONE.matches ? TALL : WIDE;

  byId("scene").setAttribute("viewBox", `0 0 ${layout.width} ${layout.height}`);

  for (const [id, box] of Object.entries(layout.boxes)) {
    const [rect, label] = byId(`n-${id}`).children;
    const labelY = box.bottom ? box.y + box.h - 10 : box.y + 18;

    set(rect, { x: box.x, y: box.y, width: box.w, height: box.h });
    set(label, { x: box.x + 12, y: labelY });
  }

  for (const [id, d] of Object.entries(layout.wires)) {
    byId(`w-${id}`).setAttribute("d", d);
  }

  for (const [id, node] of Object.entries(layout.nodes)) {
    const [rect, title, ...sub] = byId(`n-${id}`).children;

    set(rect, { x: node.x, y: node.y, width: node.w, height: node.h });
    set(title, { x: node.x + 12, y: node.y + 24 });
    sub.forEach((line, i) => set(line, { x: node.x + 12, y: node.y + 44 + i * 18 }));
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
  const forward = `${from}-${to}` in WIDE.wires;
  const path = byId<SVGPathElement>(forward ? `w-${from}-${to}` : `w-${to}-${from}`);
  const scene = byId<SVGSVGElement>("scene");
  const color = getComputedStyle(document.documentElement).getPropertyValue(`--${kind}`).trim();
  const g = svg("g", { class: "packet" }, byId("packets"));

  svg("circle", { r: 6, fill: color }, g);

  const tag = svg("g", {}, g);
  const width = label.length * 7.2 + 16;

  svg("rect", { x: -width / 2, y: -30, width, height: 20, rx: 6, stroke: color }, tag);
  svg("text", { x: 0, y: -16, "text-anchor": "middle", fill: color }, tag).textContent = label;
  path.classList.add("active");
  const start = performance.now();

  return new Promise((resolve) => {
    function frame(now: number) {
      const t = Math.min(1, (now - start) / duration);
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      // Read every frame: the layout can change on the way.
      const length = path.getTotalLength();
      const point = path.getPointAtLength(length * (forward ? eased : 1 - eased));
      const edge = scene.viewBox.baseVal.width - width / 2 - 4;
      // The tag stays inside the diagram; the dot follows the wire.
      const shift = Math.min(Math.max(point.x, width / 2 + 4), edge) - point.x;

      g.setAttribute("transform", `translate(${point.x},${point.y})`);
      tag.setAttribute("transform", `translate(${shift},0)`);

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
