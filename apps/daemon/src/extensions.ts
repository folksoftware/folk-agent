/** The extensions every conversation selects: today's date, the web tools. */

import { createRegistry, defineExtension, section } from "@folk-agent/runtime";
import { Web } from "./web/tools.ts";

const DATE_FORMAT = {
  weekday: "long",
  year: "numeric",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
} as const;

// Changes once a day, so the prompt gets one small update a day.
const Today = defineExtension({
  name: "today",
  sections: [section("date", () => `Today is ${today()} (UTC).`)],
});

export function createAgentRegistry() {
  const registry = createRegistry();

  registry.install(Today);
  registry.install(Web);

  return registry;
}

function today() {
  return new Date().toLocaleDateString("en-US", DATE_FORMAT);
}
