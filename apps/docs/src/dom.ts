/** DOM lookups that fail fast, and HTML escaping. */

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };

export function byId<E extends Element = HTMLElement>(id: string): E {
  const found = document.querySelector<E>(`#${CSS.escape(id)}`);

  if (found === null) {
    throw new Error(`#${id} is missing`);
  }

  return found;
}

export function esc(text: string) {
  return text.replace(/[&<>]/g, (c) => ESCAPES[c] ?? c);
}
