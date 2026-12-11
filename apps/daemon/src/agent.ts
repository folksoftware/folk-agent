/** Opens the durable agent: storage, models, extensions, harness, conversations, memory passes. */

import { mkdirSync } from "node:fs";
import { DATA_DIR, DATABASE_FILE, ROOT_CONVERSATION } from "@folk-agent/core";
import type { Context } from "@folk-agent/link";
import {
  type AgentChange,
  Harness,
  type ModelRef,
  openNodeSqliteStorage,
} from "@folk-agent/runtime";
import { namedConversations } from "./conversations.ts";
import { createAgentRegistry } from "./extensions.ts";
import { instructions } from "./instructions.ts";
import { createDigests } from "./memory/digests.ts";
import { DEFAULT_MODEL, selectModel } from "./models.ts";
import { traceCommits } from "./trace.ts";

export type Agent = Awaited<ReturnType<typeof openAgent>>;

// Reports are the only trace of faulted tasks and failing hooks.
const onReport = (report: unknown) => console.error("pi-durable:", report);

/** What every conversation is configured with when opened. */
export function agentConfig(model: ModelRef): AgentChange {
  return { model, instructions: instructions() };
}

export async function openAgent(context: Context) {
  const spec = process.env.MODEL || DEFAULT_MODEL;
  const { models, model } = selectModel(spec);
  const registry = createAgentRegistry();

  mkdirSync(DATA_DIR, { recursive: true });

  const storage = await openNodeSqliteStorage(DATABASE_FILE);
  const harness = await Harness.open(storage, { models, registry, onReport }, context);

  traceCommits(harness);

  const conversation = namedConversations(harness, agentConfig(model));

  // Before `resume`, so a run the root left unfinished continues with this model.
  await conversation(ROOT_CONVERSATION, context);
  harness.resume();

  const digests = createDigests({ harness, models, model }, conversation, context);

  return { harness, conversation, digests, model: spec };
}
