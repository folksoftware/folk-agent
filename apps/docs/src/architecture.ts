/** Architecture page: C4 views from the dev server (`vite.config.mjs`), opened by clicking, with a breadcrumb. */

import { byId, esc } from "./dom.ts";
import { panZoom } from "./panzoom.ts";

type View = {
  title: string;
  parent?: string;
  svg: string;
  /** Edge ID to its two ends, for hover highlights. */
  links: Record<string, [string, string]>;
  /** Box ID to the view it opens. */
  opens: Record<string, string>;
};

const FIRST = "context";
// A press that moves less than this is a click, not a drag.
const CLICK_PX = 4;

let loading: Promise<Record<string, View>> | undefined;
let shown = FIRST;
let stopView = () => {};
let fitView = () => {};

/** Shows the view the hash names (`#architecture/daemon`), else the one shown last; loads the views once. */
export function showArchitecture() {
  loading ??= load();
  loading.then(
    (views) => open(views, viewFromHash(views)),
    (error: unknown) => {
      byId("map").textContent = String(error);
    },
  );
}

async function load() {
  const response = await fetch("/architecture.json");

  if (!response.ok) {
    throw new Error(await response.text());
  }

  const { views } = (await response.json()) as { views: Record<string, View> };

  byId("fit").addEventListener("click", () => fitView());

  byId("crumbs").addEventListener("click", (event) => {
    const step = (event.target as HTMLElement).closest("button")?.dataset.view;

    if (step !== undefined) {
      open(views, step);
    }
  });

  return views;
}

function viewFromHash(views: Record<string, View>) {
  const [section, id = FIRST] = location.hash.slice(1).split("/");

  if (section !== "architecture") {
    return shown;
  }

  return id in views ? id : FIRST;
}

function open(views: Record<string, View>, id: string) {
  const view = views[id];
  const map = byId("map");

  stopView();
  map.innerHTML = view.svg;

  const svg = map.firstElementChild as SVGSVGElement;
  const zoom = panZoom(svg);

  svg.querySelectorAll("title").forEach((title) => title.remove());

  for (const box of Object.keys(view.opens)) {
    svg.getElementById(box)?.classList.add("opens");
  }

  highlight(svg, view.links);
  onClick(svg, (target) => {
    const next = view.opens[target.closest(".node")?.id ?? ""];

    if (next !== undefined) {
      open(views, next);
    }
  });

  shown = id;
  stopView = zoom.stop;
  fitView = zoom.fit;
  crumbs(views, id);

  const hash = id === FIRST ? "#architecture" : `#architecture/${id}`;

  history.replaceState(null, "", hash);
}

/** The path from the first view to this one; every step but the last is a button that opens its view. */
function crumbs(views: Record<string, View>, id: string) {
  const path: string[] = [];

  for (let at: string | undefined = id; at !== undefined; at = views[at].parent) {
    path.unshift(at);
  }

  const nav = byId("crumbs");

  nav.innerHTML = path
    .map((step) =>
      step === id
        ? `<span>${esc(views[step].title)}</span>`
        : `<button data-view="${step}">${esc(views[step].title)}</button>`,
    )
    .join(`<i>›</i>`);
}

/** Calls `handle` with the element pressed, unless the press dragged the map or a second finger pinched it. */
function onClick(svg: SVGSVGElement, handle: (target: Element) => void) {
  let down: { x: number; y: number; target: Element } | undefined;

  svg.addEventListener("pointerdown", (event) => {
    down = event.isPrimary
      ? { x: event.clientX, y: event.clientY, target: event.target as Element }
      : undefined;
  });

  svg.addEventListener("pointerup", (event) => {
    const moved = down && Math.hypot(event.clientX - down.x, event.clientY - down.y);

    if (down !== undefined && moved !== undefined && moved < CLICK_PX) {
      handle(down.target);
    }

    down = undefined;
  });
}

// Hovering a box lights up its arrows and their ends; the rest fades.
export function highlight(svg: SVGSVGElement, links: View["links"]) {
  svg.addEventListener("mouseover", (event) => {
    const target = (event.target as Element).closest(".node");
    const hit = Object.entries(links).filter(
      ([, ends]) => target !== null && ends.includes(target.id),
    );

    svg.querySelectorAll(".hi").forEach((element) => element.classList.remove("hi"));
    svg.classList.toggle("focus", hit.length > 0);

    for (const [id, [tail, head]] of hit) {
      for (const end of [id, tail, head]) {
        svg.getElementById(end)?.classList.add("hi");
      }
    }
  });
}
