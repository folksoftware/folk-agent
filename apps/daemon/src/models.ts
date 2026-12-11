/** The agent's model, from `MODEL`: Anthropic (default), a local Ollama model, or an echo. */

import { messageText } from "@folk-agent/core";
import {
  anthropicProvider,
  createFauxCore,
  createModels,
  createProvider,
  fauxAssistantMessage,
  type FauxResponseFactory,
  type Model,
  openAICompletionsApi,
  type ProviderAuth,
} from "@folk-agent/models";
import type { ModelRef } from "@folk-agent/runtime";

export const DEFAULT_MODEL = "anthropic/claude-sonnet-5-5";

const OLLAMA_URL = "http://localhost:11434/v1";
const ECHO_TOKENS_PER_SECOND = 40;

// openai-completions refuses to send without a key; Ollama ignores it.
const keyless: ProviderAuth = {
  apiKey: { name: "none", resolve: async () => ({ auth: { apiKey: "unused" } }) },
};

/** Registers only the chosen provider: `anthropic/<id>`, `ollama/<id>` or `faux`; throws otherwise. */
export function selectModel(spec: string) {
  const [provider = "", modelId = ""] = splitOnce(spec, "/");
  const models = createModels();

  if (provider === "anthropic") {
    models.setProvider(anthropicProvider()); // reads ANTHROPIC_API_KEY
  } else if (provider === "ollama") {
    models.setProvider(ollamaProvider(modelId));
  } else if (provider === "faux") {
    models.setProvider(echoProvider());
  }

  const model: ModelRef = { provider, modelId: provider === "faux" ? "echo" : modelId };

  if (models.getModel(model.provider, model.modelId) === undefined) {
    throw new Error(`Unknown MODEL "${spec}": anthropic/<id>, ollama/<id> or faux`);
  }

  return { models, model };
}

/** A local Ollama model; the server needs `OLLAMA_CONTEXT_LENGTH=32768`. */
function ollamaProvider(id: string) {
  const model: Model<"openai-completions"> = {
    id,
    name: `${id} (Ollama)`,
    api: "openai-completions",
    provider: "ollama",
    baseUrl: OLLAMA_URL,
    // Sends `reasoning_effort: "none"` while thinking is off; thinking models (qwen3.5) think otherwise.
    reasoning: true,
    thinkingLevelMap: { off: "none" },
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 32_768,
    maxTokens: 8192,
  };

  return createProvider({
    id: "ollama",
    name: "Ollama",
    baseUrl: OLLAMA_URL,
    auth: keyless,
    models: [model],
    api: openAICompletionsApi(),
  });
}

/** Streams back the last user message, for client work without any model. */
function echoProvider() {
  const core = createFauxCore({
    provider: "faux",
    models: [{ id: "echo" }],
    tokensPerSecond: ECHO_TOKENS_PER_SECOND,
  });

  // A fresh response per request, so parallel conversations never empty the queue.
  const queued =
    (stream: typeof core.stream): typeof core.stream =>
    (model, context, options) => {
      core.setResponses([echo]);

      return stream(model, context, options);
    };

  return createProvider({
    id: "faux",
    name: "Faux",
    auth: keyless,
    models: core.models,
    api: { stream: queued(core.stream), streamSimple: queued(core.streamSimple) },
  });
}

const echo: FauxResponseFactory = ({ messages }) => {
  const input = messages.findLast((message) => message.role === "user");
  const text = input === undefined ? "" : messageText(input);

  return fauxAssistantMessage(`Echo: ${text}`);
};

/** `text` split at the first `separator`: ["a", "b/c"]; one part when there is none. */
function splitOnce(text: string, separator: string) {
  const at = text.indexOf(separator);

  return at === -1 ? [text] : [text.slice(0, at), text.slice(at + separator.length)];
}
