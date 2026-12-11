/** The scenarios, in switch order. */

import { busy } from "./busy.ts";
import { crash } from "./crash.ts";
import { memory } from "./memory.ts";
import { message } from "./message.ts";
import { start } from "./start.ts";
import { tools } from "./tools.ts";

export const SCENARIOS = [start, message, busy, crash, tools, memory];
