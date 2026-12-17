/** The inspector's panels: what the screens show and what the view and SQLite hold, as HTML. */

import { esc } from "./dom.ts";
import type { Row, State } from "./types.ts";

/** Renders a state; `prev` marks what is new since then. */
type Render = (s: State, prev: State) => string;

const none = (text: string) => `<div class="kv"><b>${text}</b></div>`;

function renderView(s: State, prev: State) {
  if (s.view.gone) {
    return `<div class="gone">daemon down: no view</div>`;
  }

  const known = new Set(prev.view.entries.map((e) => e.id));
  const entries = s.view.entries
    .map(
      (e) =>
        `<span class="chip ${known.has(e.id) ? "" : "new"}">#${e.id} <i>${e.kind}</i> ${esc(e.text)}</span>`,
    )
    .join("");
  let html = `<div class="section-label">entries</div>${entries || none("(none)")}`;

  html += `<div class="section-label">docs["pi.live"]</div><div class="kv"><b>run:</b> ${s.view.run ? "running" : "none"}</div>`;

  if (s.view.partial) {
    html += `<div class="kv partial">text: ${esc(s.view.partial)}</div>`;
  }

  if (s.view.retry) {
    html += `<div class="kv"><b>retry:</b> ${esc(s.view.retry)}</div>`;
  }

  if (s.view.failure) {
    html += `<div class="kv"><b>runFailure:</b> ${esc(s.view.failure)}</div>`;
  }

  html += `<div class="section-label">docs["pi.inbox"]</div>`;
  html += s.view.inbox.length
    ? s.view.inbox.map((t) => `<span class="chip new">${esc(t)}</span>`).join("")
    : none("(empty)");

  return html;
}

function renderDb(s: State, prev: State) {
  if (s.db.closed) {
    return `<div class="gone">no storage open</div>`;
  }

  const table = (name: "entries" | "tasks" | "submissions" | "documents") => {
    const known = new Set(prev.db[name].map((r) => `${r.id}:${r.v}`));
    const label = (r: Row) =>
      name === "documents"
        ? `<i>${r.kind}</i> ${esc(r.text)} <i>(rev ${r.v})</i>`
        : `#${r.id} <i>${r.kind}</i> ${esc(r.text)}`;
    const rows = s.db[name]
      .map(
        (r) => `<span class="chip ${known.has(`${r.id}:${r.v}`) ? "" : "new"}">${label(r)}</span>`,
      )
      .join("");

    return `<div class="section-label">${name}</div>${rows || none("(empty)")}`;
  };
  const note = s.db.note
    ? `<div class="kv" style="margin-top:8px"><b>${esc(s.db.note)}</b></div>`
    : "";

  return table("entries") + table("tasks") + table("submissions") + table("documents") + note;
}

function renderCli(s: State) {
  if (!s.cli.on) {
    return `<div class="help">${esc(s.cli.after ?? "(not running)")}</div>`;
  }

  // As in the CLI: a blank line before the entries and one above the prompt.
  let html = `<div class="help">Enter sends. Ctrl+C aborts…</div>`;

  if (s.cli.lines.length > 0) {
    html += "<br>";
  }

  for (const line of s.cli.lines) {
    html += `<div class="${line.c}">${esc(line.t)}</div>`;
  }

  if (s.view.partial && !s.view.gone) {
    html += `<div>${esc(s.view.partial)}</div>`;
  }

  if (s.cli.status) {
    html += `<div class="status">${esc(s.cli.status)}</div>`;
  }

  for (const queued of s.view.gone ? [] : s.view.inbox) {
    html += `<div class="status">queued: ${esc(queued)}</div>`;
  }

  return `${html}<br><div>&gt; ${esc(s.cli.input)}<span class="cursor">&nbsp;</span></div>`;
}

function renderTg(s: State) {
  let html = s.tg.on ? "" : `<div class="typing">Telegram client not running</div>`;

  for (const bubble of s.tg.bubbles) {
    html += `<div class="bubble ${bubble.c}">${esc(bubble.t)}</div>`;
  }

  if (s.tg.typing) {
    html += `<div class="typing">folk-agent is typing…</div>`;
  }

  if (s.tg.note) {
    html += `<div class="typing">${esc(s.tg.note)}</div>`;
  }

  return html;
}

/** Inspector tabs: each shows two panels, by element ID. */
export const PANES: Record<string, Record<string, Render>> = {
  screens: { pCli: renderCli, pTg: renderTg },
  state: { pView: renderView, pDb: renderDb },
};
