/** Model calls, providers and message types: pi-ai, re-exported until we write our own. */

export {
  type AssistantMessage,
  contentText,
  type Message,
  type Model,
  type ProviderAuth,
  type Tool,
} from "@earendil-works/pi-ai";
export { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
export { createModels, createProvider, type Models } from "@earendil-works/pi-ai/models";
export { anthropicProvider } from "@earendil-works/pi-ai/providers/anthropic";
export {
  createFauxCore,
  type FauxResponseFactory,
  fauxAssistantMessage,
} from "@earendil-works/pi-ai/providers/faux";
export { validateToolCall } from "@earendil-works/pi-ai/utils/validation";
