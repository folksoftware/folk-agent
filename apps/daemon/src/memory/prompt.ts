/** The `memory` prompt section: how to keep memory, the core note, and a catalog of the other notes. */

import { section } from "@folk-agent/runtime";
import { CORE, Memory, type MemoryState } from "./doc.ts";

const RULES = `Your long-term memory: notes kept with the memory tools, the same across this conversation's resets.
- Remember what lasts: stated preferences, facts about the user, people, places, servers, plans, decisions. Not small talk, not what you can look up, never secrets (passwords, keys, codes).
- "${CORE}" holds the few facts nearly every reply needs. Keep it short: it is in every request.
- Everything else goes in focused notes, one home per fact. Update or delete what is outdated.
- Read a note before answering when its "read if" matches.
- Save without asking when the user states something lasting; confirm in a word only when asked to remember.`;

const EMPTY: MemoryState = { notes: {} };

export const memorySection = section("memory", async (input, context) => {
  const memory = await input.read.snapshot(Memory, input.conversationId, context);

  return renderMemory(memory ?? EMPTY);
});

/** The section's text; changes only when the core note or the catalog does. */
export function renderMemory({ notes }: MemoryState): string {
  const core = notes[CORE]?.body.trim() || "(empty)";
  const others = Object.entries(notes)
    .filter(([path]) => path !== CORE)
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([path, note]) => `- ${path}: ${note.description} (read if: ${note.readIf})`);
  const catalog = others.length > 0 ? others.join("\n") : "(none yet)";

  return `${RULES}\n\n## ${CORE}\n${core}\n\n## Notes\n${catalog}`;
}
