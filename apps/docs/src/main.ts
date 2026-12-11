/** Entry: the sidebar's pages, the demo's diagram, player and tabs; the URL hash names the page. */

import { showArchitecture } from "./architecture.ts";
import { showDeployment } from "./deployment.ts";
import { byId } from "./dom.ts";
import { createPlayer } from "./player.ts";
import { SCENARIOS } from "./scenarios/index.ts";
import { drawScene } from "./scene.ts";
import { tabs } from "./tabs.ts";

drawScene();

const player = createPlayer(SCENARIOS);

player.choose("message");
tabs(byId("inspector"), player.setPane);

// The Architecture page keeps its own hash: `#architecture/<view>`.
const showPage = tabs(byId("sections"), (id) => {
  if (id !== "demo") {
    player.pause();
  }

  if (id === "architecture") {
    showArchitecture();

    return;
  }

  if (id === "deployment") {
    showDeployment();
  }

  history.replaceState(null, "", id === "demo" ? location.pathname : `#${id}`);
});

const hash = location.hash.slice(1);

if (hash === "deployment") {
  showPage(hash);
}

if (hash.startsWith("architecture")) {
  showPage("architecture");
}
