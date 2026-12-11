/** Calls a tool on Exa's hosted MCP server: web search and page reading, no API key. */

import type { Context } from "@folk-agent/link";
import {
  type CallToolResult,
  McpClient,
  McpSessionExpiredError,
  StreamableHttpTransport,
} from "@folk-agent/mcp";

const EXA_MCP_URL = "https://mcp.exa.ai/mcp";
const TIMEOUT_MS = 60_000;

/** One session, opened on the first call and kept for the next ones. */
let session: Promise<McpClient> | undefined;

/** The tool's text. Throws on any failure; the model gets the message as the tool's result. */
export async function callExa(
  tool: string,
  args: Record<string, unknown>,
  context: Context,
): Promise<string> {
  const options = { signal: context.abortSignal };
  const client = await open();

  const result = await client.callTool(tool, args, options).catch(async (error) => {
    // A session Exa dropped: the call goes once more, on a new one.
    if (!(error instanceof McpSessionExpiredError)) {
      throw error;
    }

    await drop(client);

    return (await open()).callTool(tool, args, options);
  });

  return textOf(result);
}

function open() {
  session ??= connect().catch((error) => {
    session = undefined;
    throw error;
  });

  return session;
}

async function connect() {
  const client = new McpClient({
    name: "folk-agent",
    version: "1.0.0",
    requestTimeoutMs: TIMEOUT_MS,
  });
  const transport = new StreamableHttpTransport({ url: EXA_MCP_URL, openGetStream: false });

  await client.connect(transport);

  return client;
}

/** Forgets `client`'s session unless a newer one replaced it already. */
async function drop(client: McpClient) {
  if ((await session) === client) {
    session = undefined;
  }

  await client.close();
}

function textOf({ content, isError, _meta: meta }: CallToolResult): string {
  // The free endpoint reports its rate limit as a normal result with this flag.
  if (meta?.["ai.exa/rateLimited"] === true) {
    throw new Error("Exa's free endpoint is rate-limited; try again later");
  }

  const text = content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n\n");

  if (isError === true) {
    throw new Error(text || "Exa returned an error");
  }

  return text;
}
