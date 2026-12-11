/** The deployment as a C4 view, from compose.yaml, the Dockerfile, the scripts and the code: machine, host, services. */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  boundary,
  C,
  card,
  esc,
  graph,
  nameOf,
  OUTSIDE,
  outsideNode,
  readModel,
  sameRank,
  STORE,
  unitOf,
} from "./architecture-map.mjs";

// What the files can't tell: how this machine reaches the host.
const REMOTE = { use: "Builds, starts, reads logs", tech: "Docker over SSH" };

/**
 * The view's dot and its edges by ID. `compose` is `docker compose config --no-env-resolution --no-interpolate` as
 * JSON (no secrets in it); `cruise` is dependency-cruiser's JSON, for the sockets and outside services.
 */
export function deploymentView(cruise, compose, root) {
  const read = (path) => readFileSync(join(root, path), "utf8");
  const model = readModel(cruise, root);
  const scripts = JSON.parse(read("package.json")).scripts;
  const remote = read("scripts/remote");
  const base = lastMatch(read("Dockerfile"), /^FROM \S+?-(\w+)/gm);
  const files = [...read("packages/core/src/paths.ts").matchAll(/join\(DATA_DIR, "([^"]+)"\)/g)];
  const services = Object.entries(compose.services).map(([id, service]) =>
    containerOf(id, service, base, remote),
  );
  const attached = attachedApps(remote, scripts);
  const restart = unique(Object.values(compose.services).map((service) => service.restart));
  const commands = Object.keys(scripts).filter((name) =>
    scripts[name].startsWith("scripts/remote"),
  );
  const secrets = Object.values(compose.services).flatMap((service) =>
    service.env_file.map((file) => /:-([^}]+)\}/.exec(file.path)?.[1] ?? file.path),
  );
  const volume = services.find((service) => service.volume)?.volume;

  const app = (id) => {
    const script = attached.get(id);
    const label = card(
      nameOf(id),
      "Container",
      model.description(id),
      script && `While attached: pnpm ${script}`,
    );

    return `"${id}" [id="${id}" label=${label}]`;
  };

  const container = ({ id, apps, summary }) =>
    `subgraph "cluster_${id}" { label=<<B>${esc(id)} container</B>   <FONT COLOR="${C.faint}">${esc(summary)}</FONT>> style="rounded,filled" fillcolor="${C.raised}" color="${C.strong}" margin=12\n${apps.map(app).join("\n")}\n}`;

  const deployed = new Set(services.flatMap((service) => service.apps));
  const sockets = model.links
    .filter((link) => deployed.has(unitOf(link.from)) && deployed.has(unitOf(link.to)))
    .map(({ from, to, use, tech }) => ({ from: unitOf(from), to: unitOf(to), use, tech }));
  const mounts = services
    .filter((service) => service.volume)
    .map(({ apps, volume: mount }) => ({
      from: apps[0],
      to: "volume",
      use: `Mounts ${mount.target}`,
      tech: mount.read_only ? "read-only" : "read-write",
    }));
  const outward = model.talks
    .filter((talk) => deployed.has(unitOf(talk.from)))
    .map(({ from, to, use, tech }) => ({ from: unitOf(from), to, use, tech }))
    .filter((talk) => OUTSIDE.some((thing) => thing.id === talk.to && !thing.local));
  const edges = unique([
    { from: "compose", to: "engine", ...REMOTE },
    ...sockets,
    ...mounts,
    ...outward,
  ]);
  const outside = OUTSIDE.filter((thing) => edges.some((edge) => edge.to === thing.id));
  const writer = mounts.find((mount) => mount.tech === "read-write")?.from;

  return graph(
    [
      // Top to bottom (user, 2026-12-17): this machine, the host, outside services.
      "graph [rankdir=TB]",
      boundary("This machine", "Laptop", [
        box(
          "compose",
          "Docker Compose",
          "Infrastructure",
          `pnpm ${commands.join(", ")}`,
          `Secrets from ${secrets.join(", ")}`,
        ),
      ]),
      boundary("Deploy host", "DEPLOY_HOST", [
        box(
          "engine",
          "Docker engine",
          "Infrastructure",
          `Builds the image, runs the containers (restart: ${restart.join(", ")})`,
        ),
        ...services.map(container),
        // Rows: what the machine reaches (engine, attached apps), the volume's writer beside it, then outside.
        ...services.map(({ apps }) => `"compose" -> "${apps.at(-1)}" [style=invis]`),
        writer ? `{ rank=same "${writer}" "volume" }` : "",
        `"volume" [id="volume" label=${card(`${volume.source} volume`, "Docker volume", files.map((file) => file[1]).join(", "))} ${STORE}]`,
      ]),
      sameRank(outside.map(outsideNode), "max"),
    ],
    edges,
    {},
  );
}

/** A compose service: the app its command runs, its sandbox in a few words, its data volume. */
function containerOf(id, service, base, remote) {
  const command = service.command.join(" ");
  const main = /\b(apps\/[^/]+)\/src\/main\.ts/.exec(command)?.[1];

  if (main === undefined) {
    throw new Error(`compose service ${id} runs no app: ${command}`);
  }

  const volume = service.volumes?.find((mount) => mount.type === "volume");
  const extra = [
    ...remote.matchAll(/exec docker compose exec (\S+) node (apps\/[^/]+)\/src\/main\.ts/g),
  ]
    .filter((match) => match[1] === id)
    .map((match) => match[2]);
  const summary = [
    base && base[0].toUpperCase() + base.slice(1),
    service.read_only && "read-only",
    service.cap_drop?.includes("ALL") && "no capabilities",
    volume?.read_only && `${volume.source} volume read-only`,
  ]
    .filter(Boolean)
    .join(", ");

  return { id, apps: [main, ...extra], summary, volume };
}

/** Apps started inside a running container by a remote subcommand, with the pnpm script that runs it. */
function attachedApps(remote, scripts) {
  const attached = new Map();

  for (const [, subcommand, app] of remote.matchAll(
    /^\s*(\w+)\)\s*\n\s*exec docker compose exec \S+ node (apps\/[^/]+)\/src\/main\.ts/gm,
  )) {
    const script = Object.keys(scripts).find(
      (name) => scripts[name] === `scripts/remote ${subcommand}`,
    );

    attached.set(app, script);
  }

  return attached;
}

function box(id, name, kind, ...lines) {
  return `"${id}" [id="${id}" label=${card(name, kind, ...lines)}]`;
}

function lastMatch(text, pattern) {
  return [...text.matchAll(pattern)].at(-1)?.[1];
}

/** Values without repeats; objects compared by their JSON. */
function unique(values) {
  const seen = new Map(values.map((value) => [JSON.stringify(value), value]));

  return [...seen.values()];
}
