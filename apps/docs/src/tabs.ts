/** Tabs and switches: each button shows the element its `data-id` names and hides the others'. */

import { byId } from "./dom.ts";

/** Wires the buttons in `nav`; returns the function that selects one by ID. */
export function tabs(nav: HTMLElement, onSelect?: (id: string) => void) {
  const buttons = [...nav.querySelectorAll<HTMLButtonElement>("button")];

  const select = (id: string) => {
    for (const button of buttons) {
      const on = button.dataset.id === id;

      button.classList.toggle("on", on);

      if (on) {
        button.classList.remove("dot");
      }

      byId(button.dataset.id ?? "").hidden = !on;
    }

    onSelect?.(id);
  };

  nav.addEventListener("click", (event) => {
    const id = (event.target as Element).closest("button")?.dataset.id;

    if (id !== undefined) {
      select(id);
    }
  });

  return select;
}
