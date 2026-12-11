/** Plays the scenarios: Next animates a step's packets, Back and scenario changes jump without animation. */

import { byId, esc } from "./dom.ts";
import { PANES } from "./panels.ts";
import { clearPackets, markParts, send } from "./scene.ts";
import type { Scenario, State } from "./types.ts";

const PACKET_MS = 1440;
const PAUSE_MS = 2900;

export function createPlayer(scenarios: readonly Scenario[]) {
  let scenario = scenarios[0];
  let index = 0;
  let playing = false;
  // Bumped to cancel running animations.
  let token = 0;
  let pane = "screens";

  const play = byId<HTMLButtonElement>("play");
  const prev = byId<HTMLButtonElement>("prev");
  const next = byId<HTMLButtonElement>("next");

  function stateAt(i: number): State {
    const s = scenario.initial();

    for (const step of scenario.steps.slice(0, i)) {
      step.apply?.(s);
    }

    return s;
  }

  function paint(s: State, before: State) {
    markParts(s.off, scenario.steps[index - 1]?.hl ?? []);

    for (const panels of Object.values(PANES)) {
      for (const [id, render] of Object.entries(panels)) {
        byId(id).innerHTML = render(s, before);
      }
    }
  }

  // A dot on the hidden inspector tab whose panels the current step changed.
  function markChanges() {
    const before = stateAt(Math.max(0, index - 1));
    const after = stateAt(index);

    for (const [id, panels] of Object.entries(PANES)) {
      const changed = Object.values(panels).some(
        (render) => render(before, before) !== render(after, after),
      );

      byId("inspector")
        .querySelector(`[data-id="${id}"]`)
        ?.classList.toggle("dot", changed && id !== pane);
    }
  }

  function caption() {
    const total = scenario.steps.length;
    const step = scenario.steps[index - 1];

    byId("count").textContent = index === 0 ? `${total} steps` : `Step ${index} of ${total}`;
    byId("title").textContent = step ? step.title : scenario.name;
    byId("text").textContent = step ? step.text : scenario.intro;
    byId("refs").innerHTML = (step?.refs ?? []).map((ref) => `<code>${esc(ref)}</code>`).join("");
    byId("bar").style.width = `${(index / total) * 100}%`;
    prev.disabled = index === 0;
    next.disabled = index === total;
  }

  function show(i: number) {
    token++;
    clearPackets();
    index = i;
    caption();
    const s = stateAt(i);

    paint(s, s);
    markChanges();
  }

  async function advance() {
    if (index >= scenario.steps.length) {
      setPlaying(false);

      return;
    }

    const mine = ++token;
    const current = () => mine === token;
    const step = scenario.steps[index];
    const before = stateAt(index);

    index++;
    caption();
    paint(before, before);

    for (const group of step.flow ?? []) {
      // oxlint-disable-next-line no-await-in-loop -- groups play one after another
      const done = await Promise.all(group.map((packet) => send(packet, PACKET_MS, current)));

      if (!done.every(Boolean)) {
        return;
      }
    }

    paint(stateAt(index), before);
    markChanges();

    if (playing) {
      setTimeout(() => current() && playing && advance(), PAUSE_MS);
    }
  }

  function setPlaying(on: boolean) {
    playing = on;
    play.textContent = on ? "Pause" : index >= scenario.steps.length ? "Replay" : "Play";
  }

  /** Stops playback, showing the step it was on in full. */
  function pause() {
    if (!playing) {
      return;
    }

    setPlaying(false);
    show(index);
  }

  function choose(id: string) {
    scenario = scenarios.find((s) => s.id === id) ?? scenarios[0];
    setPlaying(false);
    show(0);

    for (const button of byId("scenarios").querySelectorAll<HTMLButtonElement>("button")) {
      button.classList.toggle("on", button.dataset.id === scenario.id);
    }
  }

  for (const s of scenarios) {
    const button = document.createElement("button");

    button.textContent = s.name;
    button.dataset.id = s.id;
    button.addEventListener("click", () => choose(s.id));
    byId("scenarios").appendChild(button);
  }

  next.addEventListener("click", () => {
    setPlaying(false);
    void advance();
  });
  prev.addEventListener("click", () => {
    setPlaying(false);
    show(index - 1);
  });
  play.addEventListener("click", () => {
    if (playing) {
      pause();

      return;
    }

    if (index >= scenario.steps.length) {
      show(0);
    }

    setPlaying(true);
    void advance();
  });

  return {
    choose,
    pause,
    setPane: (id: string) => {
      pane = id;
    },
  };
}
