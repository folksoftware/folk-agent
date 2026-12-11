/** The `web` extension: web search and page reading, both served by Exa. */

import type { Context } from "@folk-agent/link";
import { defineExtension, defineTool, type ToolExecutionResult } from "@folk-agent/runtime";
import { callExa } from "./exa.ts";

/** Runs the Exa tool; parameters mirror Exa's, and the harness validated them, so arguments pass as they are. */
function viaExa(tool: string) {
  return async (args: unknown, _api: unknown, context: Context): Promise<ToolExecutionResult> => {
    const text = await callExa(tool, args as Record<string, unknown>, context);

    return { output: [{ type: "text", text }] };
  };
}

const webSearch = defineTool({
  name: "web_search",
  description: [
    "Search the web for current information.",
    'Describe the ideal page, not keywords: "blog post comparing React and Vue performance", not "React vs Vue".',
    "Read a result in full with web_fetch.",
  ].join("\n"),
  parameters: {
    type: "object",
    properties: {
      query: {
        type: "string",
        minLength: 1,
        description: "Natural-language description of the ideal page.",
      },
      objective: {
        type: "string",
        minLength: 1,
        maxLength: 4096,
        description:
          "Goal of this search: which pages should rank first or be excluded, which facts to pull from them.",
      },
      numResults: { type: "integer", minimum: 1, description: "Results to return, default 10." },
    },
    required: ["query", "objective"],
    additionalProperties: false,
  },
  replay: "safe",
  execute: viaExa("web_search_exa"),
});

const webFetch = defineTool({
  name: "web_fetch",
  description: "Read web pages as Markdown. Several URLs go in one call.",
  parameters: {
    type: "object",
    properties: {
      urls: {
        type: "array",
        items: { type: "string" },
        minItems: 1,
        description: "Pages to read.",
      },
      maxCharacters: {
        type: "integer",
        minimum: 1,
        description:
          "Characters per page, default 20000. One call returns at most 40000 bytes, split across its URLs.",
      },
      offset: {
        type: "integer",
        minimum: 0,
        description:
          "Character to start each page from, default 0. A page cut short ends with the offset to continue from.",
      },
    },
    required: ["urls"],
    additionalProperties: false,
  },
  replay: "safe",
  execute: viaExa("web_fetch_exa"),
});

export const Web = defineExtension({ name: "web", tools: [webSearch, webFetch] });
