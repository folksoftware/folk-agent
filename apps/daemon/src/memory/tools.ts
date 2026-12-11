/** The `memory` extension: tools that keep this conversation's notes, and the section that shows them. */

import type { Context } from "@folk-agent/link";
import {
  defineExtension,
  defineTool,
  type ToolExecutionApi,
  type ToolExecutionResult,
} from "@folk-agent/runtime";
import { CORE, checkNote, Memory, type Note, PATH_SCHEMA } from "./doc.ts";
import { memorySection } from "./prompt.ts";

type Notes = Record<string, Note>;
type PathArgs = { path: string };
type WriteArgs = PathArgs & Pick<Note, "body"> & Partial<Pick<Note, "description" | "readIf">>;
type EditArgs = PathArgs & { oldText: string; newText: string };

const path = {
  ...PATH_SCHEMA,
  description: `Note path, lowercase, e.g. "people/anna". "${CORE}" is the note shown in every request.`,
};

const pathOnly = {
  type: "object",
  properties: { path },
  required: ["path"],
  additionalProperties: false,
} as const;

const memoryRead = defineTool({
  name: "memory_read",
  description: "Read a memory note in full.",
  parameters: pathOnly,
  replay: "safe",
  execute: async (args, api, context) => {
    const { path: target } = args as PathArgs;
    const memory = await api.snapshot(Memory, api.conversationId, context);
    const note = memory?.notes[target];

    if (note === undefined) {
      throw new Error(`No note "${target}".`);
    }

    return text(`${target} (updated ${note.updated})\n\n${note.body}`);
  },
});

const memoryWrite = defineTool({
  name: "memory_write",
  description:
    "Create or replace a memory note. Other notes need a description and a read-if; the core note does not.",
  parameters: {
    type: "object",
    properties: {
      path,
      body: { type: "string", description: "The note's whole text." },
      description: {
        type: "string",
        maxLength: 200,
        description: "One line: what the note holds.",
      },
      readIf: { type: "string", maxLength: 200, description: "One line: when to read it." },
    },
    required: ["path", "body"],
    additionalProperties: false,
  },
  replay: "safe",
  execute: async (args, api, context) => {
    const { path: target, body, description = "", readIf = "" } = args as WriteArgs;

    checkNote(target, { description, readIf, body });

    const updated = new Date(api.now()).toISOString();

    await change(api, context, (notes) => {
      notes[target] = { description, readIf, body, updated };
    });

    return text(`Saved ${target}.`);
  },
});

// No replay: run twice, the first edit would make the second fail.
const memoryEdit = defineTool({
  name: "memory_edit",
  description: "Replace one exact, unique piece of a memory note's text.",
  parameters: {
    type: "object",
    properties: {
      path,
      oldText: {
        type: "string",
        minLength: 1,
        description: "Text to replace; must occur exactly once.",
      },
      newText: { type: "string", description: "Replacement, empty to remove." },
    },
    required: ["path", "oldText", "newText"],
    additionalProperties: false,
  },
  execute: async (args, api, context) => {
    const { path: target, oldText, newText } = args as EditArgs;
    const updated = new Date(api.now()).toISOString();

    await change(api, context, (notes) => {
      const note = notes[target];

      if (note === undefined) {
        throw new Error(`No note "${target}".`);
      }

      const count = note.body.split(oldText).length - 1;

      if (count !== 1) {
        throw new Error(`oldText occurs ${count} times in "${target}"; it must occur once.`);
      }

      // A function, so `$` patterns in newText stay literal.
      const body = note.body.replace(oldText, () => newText);

      checkNote(target, { ...note, body });
      notes[target] = { ...note, body, updated };
    });

    return text(`Edited ${target}.`);
  },
});

const memoryDelete = defineTool({
  name: "memory_delete",
  description: "Delete a memory note that is wrong or no longer true.",
  parameters: pathOnly,
  replay: "safe",
  execute: async (args, api, context) => {
    const { path: target } = args as PathArgs;

    const existed = await change(api, context, (notes) => {
      const found = target in notes;

      delete notes[target];

      return found;
    });

    return text(existed ? `Deleted ${target}.` : `No note "${target}"; nothing to delete.`);
  },
});

export const MemoryExtension = defineExtension({
  name: "memory",
  tools: [memoryRead, memoryWrite, memoryEdit, memoryDelete],
  sections: [memorySection],
});

function text(value: string): ToolExecutionResult {
  return { output: [{ type: "text", text: value }] };
}

/** Edits this conversation's notes in the tool call's own commit. */
async function change<T>(api: ToolExecutionApi, context: Context, edit: (notes: Notes) => T) {
  return api.commit(async (tx) => {
    const memory = await tx.doc(Memory, api.conversationId);

    return edit(memory.notes);
  }, context);
}
