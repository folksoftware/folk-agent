/** Deployment page: the C4 deployment view from the dev server (`vite.config.mjs`), loaded once. */

import { highlight } from "./architecture.ts";
import { byId } from "./dom.ts";
import { panZoom } from "./panzoom.ts";

let loading: Promise<void> | undefined;

export function showDeployment() {
  loading ??= load().catch((error: unknown) => {
    byId("deploy-map").textContent = String(error);
  });
}

async function load() {
  const response = await fetch("/deployment.json");

  if (!response.ok) {
    throw new Error(await response.text());
  }

  const view = (await response.json()) as { svg: string; links: Record<string, [string, string]> };
  const map = byId("deploy-map");

  map.innerHTML = view.svg;

  const svg = map.firstElementChild as SVGSVGElement;
  const zoom = panZoom(svg);

  svg.querySelectorAll("title").forEach((title) => title.remove());
  highlight(svg, view.links);
  byId("deploy-fit").addEventListener("click", () => zoom.fit());
}
