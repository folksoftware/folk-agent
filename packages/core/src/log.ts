/** Logs one line per event, on stderr. LOG=debug for more details. */

const DEBUG = process.env.LOG === "debug";
const MAX_TEXT = 60;
const PLAIN = /^[\w.:#@/+-]+$/;
const noop = () => {};

export function logger(scope: string) {
  const write = (event: string, fields: Record<string, unknown> = {}) => {
    const pairs = Object.entries(fields)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => `${key}=${show(value)}`);

    console.error([new Date().toISOString().slice(11, 23), scope, event, ...pairs].join(" "));
  };

  return { info: write, debug: DEBUG ? write : noop };
}

function show(value: unknown): string {
  if (typeof value !== "string") {
    return JSON.stringify(value);
  }

  if (PLAIN.test(value)) {
    return value;
  }

  const v = value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}...` : value;

  return JSON.stringify(v);
}
