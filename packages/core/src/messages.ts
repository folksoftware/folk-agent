/** Text from pi-ai messages. */

import { type AssistantMessage, contentText, type Message } from "@folk-agent/models";
import type { RunFailure } from "@folk-agent/runtime";

/** The text of a user or assistant message, without thinking or tool calls; "" for other roles. */
export function messageText(message: Message): string {
  return message.role === "toolResult" ? "" : contentText(message.content, "");
}

/** Why an input went unanswered, as every interface shows it. */
export function failureText({ reason, detail }: Pick<RunFailure, "reason" | "detail">): string {
  return `[unanswered: ${reason}${detail ? ` - ${detail}` : ""}]`;
}

/** The model's visible reasoning in an answer. */
export function thinkingText(message: Pick<AssistantMessage, "content">): string {
  return message.content
    .filter((block) => block.type === "thinking")
    .map((block) => block.thinking)
    .join("\n\n");
}
