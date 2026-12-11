/** The architecture as C4 views from dependency-cruiser's JSON: context, containers, and each container's modules. */

import { readFileSync } from "node:fs";
import { join } from "node:path";

// What imports can't show. Datastores and outside services are tied to the files whose source matches `detect`.
const PEOPLE = [
  { id: "owner", name: "Owner", summary: "Chats in the terminal and on Telegram" },
  { id: "groups", name: "Group members", summary: "Talk in the Telegram groups the bot is in" },
];
const STORES = [
  {
    id: "sqlite",
    name: "SQLite",
    summary: "Conversations and memory notes",
    detect: /openNodeSqliteStorage\(/,
    use: "Stores everything",
    tech: "SQL",
  },
];
const OUTSIDE = [
  {
    id: "anthropic",
    name: "Anthropic",
    summary: "Claude models",
    detect: /anthropicProvider\(/,
    use: "Model calls",
    tech: "HTTPS",
  },
  {
    id: "ollama",
    name: "Ollama",
    summary: "Local models, offline",
    detect: /localhost:11434/,
    use: "Model calls, offline",
    tech: "HTTP",
    // On the machine the daemon runs on: never part of the deployment.
    local: true,
  },
  {
    id: "exa",
    name: "Exa",
    summary: "Web search and page reading",
    detect: /mcp\.exa\.ai/,
    use: "Searches, reads pages",
    tech: "MCP",
  },
  {
    id: "telegram-api",
    name: "Telegram",
    summary: "Bot API",
    detect: /api\.telegram\.org/,
    use: "Polls messages, sends answers",
    tech: "HTTPS",
  },
];
// Apps are the containers (processes), named by their folder; packages are shared code.
// Not part of the running system: services named in its source are not called.
const CLOSED = new Set(["apps/docs"]);
// What people use; code can't tell. Ends: a person, an app, an outside service.
const PEOPLE_LINKS = [
  { from: "owner", to: "apps/cli", use: "Chats", tech: "terminal" },
  { from: "owner", to: "telegram-api", use: "Chats privately", tech: "Telegram" },
  { from: "groups", to: "telegram-api", use: "Chat in groups", tech: "Telegram" },
  { from: "owner", to: "apps/docs", use: "Reads", tech: "browser" },
];
// The socket between the daemon and its clients: from each file that calls `connectToDaemon(` to the file that
// creates the `WebSocketServer`.
const SOCKET = {
  client: /(?<!function )connectToDaemon\(/,
  server: /new WebSocketServer\(/,
  use: "Chat calls, view",
  tech: "WebSocket, Unix socket",
};

// The demo's palette (src/style.css). The page sets the text in Commit Mono; Courier has the same advance width, so
// Graphviz lays out with it.
const C = {
  bg: "#121113",
  raised: "#1a191b",
  raised2: "#232225",
  border: "#262626",
  strong: "#3f3f46",
  text: "#fafafa",
  dim: "#a1a1aa",
  faint: "#71717a",
  grass: "#a1e770",
  commit: "#e6c06b",
  ext: "#c4a1f0",
};
const FONT = "Courier";
const URL_PATTERN = /(?:https?|wss?):\/\/[^\s"'`)]+/g;
const GRAPH = `bgcolor="transparent" pad=0.4 fontname="${FONT}" fontcolor="${C.text}" fontsize=12 labeljust=l labelloc=t`;
const NODE = `shape=box style="rounded,filled" fontname="${FONT}" fontsize=12 fontcolor="${C.text}" fillcolor="${C.raised2}" color="${C.border}" penwidth=1 margin="0.16,0.09"`;
const EDGE = `color="${C.faint}" penwidth=1.2 arrowsize=0.6 fontname="${FONT}" fontsize=10 fontcolor="${C.dim}"`;

const PERSON = `color="${C.faint}" fillcolor="${C.raised}"`;
const STORE = `fillcolor="${C.commit}24" color="${C.commit}"`;
const EXTERNAL = `style="rounded,filled,dashed" fillcolor="${C.ext}1f" color="${C.ext}"`;
const OPENS = `color="${C.strong}" penwidth=1.5`;

/** Every view: `context`, `containers`, then one per app and one for the packages. */
export function architectureViews(cruise, root) {
  const model = readModel(cruise, root);
  const apps = model.units.filter((unit) => unit.startsWith("apps/"));

  const packages = model.units.filter((unit) => unit.startsWith("packages/"));

  return {
    context: { title: "Context", ...contextView(model) },
    containers: { title: "Containers", parent: "context", ...containersView(model, apps) },
    ...Object.fromEntries(
      apps.map((app) => [
        viewId(app),
        { title: nameOf(app), parent: "containers", ...modulesView(model, [app]) },
      ]),
    ),
    packages: { title: "Packages", parent: "containers", ...modulesView(model, packages) },
  };
}

/**
 * What the declarations above miss or no longer match, for `pnpm check`: a linked file that is gone, a service no file
 * talks to, a URL no declared service covers, an app without a name or description, a module without its header line.
 */
export function checkArchitecture(cruise, root) {
  const model = readModel(cruise, root);
  const things = [...STORES, ...OUTSIDE];
  const running = model.files.filter((path) => !CLOSED.has(unitOf(path)));
  const problems = [];

  for (const link of PEOPLE_LINKS) {
    for (const end of [link.from, link.to]) {
      if (unitOf(end) !== undefined && !model.units.includes(end)) {
        problems.push(`PEOPLE_LINKS names ${end}, which no longer exists`);
      }
    }
  }

  if (!model.links.some((link) => SOCKET.client.test(model.sources.get(link.from) ?? ""))) {
    problems.push(`no socket: no file matches ${SOCKET.server} or ${SOCKET.client}`);
  }

  for (const thing of things) {
    if (!model.talks.some((talk) => talk.to === thing.id)) {
      problems.push(`no file matches ${thing.detect} for ${thing.name}`);
    }
  }

  for (const path of running) {
    for (const [url] of model.sources.get(path).matchAll(URL_PATTERN)) {
      if (!things.some((thing) => thing.detect.test(url))) {
        problems.push(`${path} calls ${url}: declare the service in OUTSIDE`);
      }
    }
  }

  for (const unit of model.units) {
    if (model.description(unit) === "") {
      problems.push(`${unit}/package.json has no description`);
    }
  }

  for (const path of model.files) {
    if (header(model.sources.get(path)) === "") {
      problems.push(`${path} does not start with a /** ... */ header line`);
    }
  }

  return unique(problems);
}

/** Files, imports, and what each app and file talks to. */
function readModel(cruise, root) {
  const read = (path) => readFileSync(join(root, path), "utf8");
  const files = cruise.modules
    .filter((module) => isOwn(module.source))
    .map((module) => module.source)
    .toSorted();
  const sources = new Map(files.map((path) => [path, read(path)]));
  const units = [...new Set(files.map(unitOf))];
  const description = (dir) => JSON.parse(read(`${dir}/package.json`)).description ?? "";
  const imports = cruise.modules
    .filter((module) => isOwn(module.source))
    .flatMap((module) =>
      module.dependencies
        .filter((dependency) => isOwn(dependency.resolved))
        .map((dependency) => ({
          from: module.source,
          to: dependency.resolved,
          typeOnly: dependency.dependencyTypes.includes("type-only"),
        })),
    );
  const talks = files
    .filter((path) => !CLOSED.has(unitOf(path)))
    .flatMap((path) =>
      [...STORES, ...OUTSIDE]
        .filter((thing) => thing.detect.test(sources.get(path)))
        .map((thing) => ({ from: path, to: thing.id, use: thing.use, tech: thing.tech })),
    );

  const server = files.find((path) => SOCKET.server.test(sources.get(path)));
  const clients = files.filter(
    (path) => !CLOSED.has(unitOf(path)) && SOCKET.client.test(sources.get(path)),
  );
  const sockets = server
    ? clients.map((path) => ({ from: path, to: server, use: SOCKET.use, tech: SOCKET.tech }))
    : [];
  const links = [...PEOPLE_LINKS, ...sockets];

  return { files, sources, units, description, imports, talks, links, system: description(".") };
}

/** Level 1: who uses the system and what it uses. */
function contextView(model) {
  const outward = unique(model.talks.map((talk) => talk.to)).filter((id) => isOutside(id));
  const edges = [
    ...model.links
      .filter((link) => isPerson(link.from))
      .map((link) => ({
        from: link.from,
        to: isOutside(link.to) ? link.to : "system",
        use: link.use,
        tech: link.tech,
      })),
    ...outward.map((id) => ({
      from: "system",
      to: id,
      use: thingOf(id).use,
      tech: thingOf(id).tech,
    })),
  ];
  const system = card("folk-agent", "Software system", model.system, "open ›");

  return graph(
    [
      sameRank(PEOPLE.map(personNode), "min"),
      `"system" [id="system" class="opens" label=${system} ${OPENS}]`,
      sameRank(OUTSIDE.map(outsideNode), "max"),
    ],
    collapse(edges),
    { system: "containers" },
  );
}

/** Level 2: the processes, the datastore, and how they connect. */
function containersView(model, apps) {
  const edges = [
    ...model.links.map((link) => ({
      from: unitOf(link.from) ?? link.from,
      to: unitOf(link.to) ?? link.to,
      use: link.use,
      tech: link.tech,
    })),
    ...model.talks.map((talk) => ({ ...talk, from: unitOf(talk.from) })),
  ];
  const packages = model.units.filter((unit) => unit.startsWith("packages/"));
  const shared = card(
    "Shared packages",
    "Code",
    packages.map((unit) => unit.split("/")[1]).join(" · "),
    "open ›",
  );
  const appNode = (app) => {
    const uses = usedPackages(model, app);
    const label = card(
      nameOf(app),
      "Container",
      model.description(app),
      uses && `uses ${uses}`,
      "open ›",
    );

    return `"${app}" [id="${app}" class="opens" label=${label} ${OPENS}]`;
  };

  const opens = Object.fromEntries([
    ...apps.map((app) => [app, viewId(app)]),
    ["packages", "packages"],
  ]);

  return graph(
    [
      sameRank(PEOPLE.map(personNode), "min"),
      boundary("folk-agent", "Software system", [
        ...apps.map(appNode),
        // Next to the datastore, below the processes: code they share, not a process.
        sameRank([
          ...STORES.map(storeNode),
          `"packages" [id="packages" class="opens" label=${shared} ${OPENS} fillcolor="${C.raised}"]`,
        ]),
      ]),
      sameRank(OUTSIDE.map(outsideNode), "max"),
    ],
    collapse(edges),
    opens,
  );
}

/** Level 3: one or more units' files by folder, their imports, and what they talk to outside. */
function modulesView(model, units) {
  const inside = (path) => units.includes(unitOf(path));
  const files = model.files.filter(inside);
  const imports = reduce(model.imports.filter((i) => inside(i.from) && inside(i.to)));
  const talks = model.talks.filter((talk) => inside(talk.from));
  const entry = (unit) => files.find((path) => path === `${unit}/src/main.ts`);
  const endOf = (id) => {
    if (inside(id)) {
      return isOwn(id) ? id : entry(id);
    }

    return unitOf(id) ?? id;
  };
  const links = model.links
    .filter((link) => inside(link.from) || inside(link.to))
    .map(({ from, to, use, tech }) => ({ from: endOf(from), to: endOf(to), use, tech }))
    .filter((link) => link.from !== undefined && link.to !== undefined);
  const neighbors = unique(
    [...links.flatMap((link) => [link.from, link.to]), ...talks.map((talk) => talk.to)].filter(
      (end) => !inside(end),
    ),
  );
  const fileNode = (path) => {
    const uses = units.length === 1 ? usedPackages(model, path) : "";
    const label = card(
      path.split("/").at(-1),
      "",
      header(model.sources.get(path)),
      uses && `uses ${uses}`,
    );

    return `"${path}" [id="${path}" label=${label}]`;
  };
  const blocks = units.map((unit) =>
    boundary(
      unit.split("/")[1],
      model.description(unit),
      folders(
        files.filter((path) => unitOf(path) === unit),
        unit,
        fileNode,
      ),
    ),
  );

  const opens = Object.fromEntries(
    neighbors.filter((id) => unitOf(id) !== undefined).map((id) => [id, viewId(id)]),
  );

  // What only calls in (people, other apps) stands at the start, before the files.
  const callers = neighbors.filter(
    (id) => links.some((link) => link.from === id) && !links.some((link) => link.to === id),
  );
  const callees = neighbors.filter((id) => !callers.includes(id));

  return graph(
    [...blocks, sameRank(callers.map(neighborNode), "min"), ...callees.map(neighborNode)],
    [...imports, ...collapse([...links, ...talks])],
    opens,
  );
}

/** Files nested in clusters by their folder below `src/`. */
function folders(paths, unit, fileNode) {
  const top = { dirs: new Map(), files: [] };

  for (const path of paths) {
    const dirs = path
      .slice(unit.length + 1)
      .replace(/^src\//, "")
      .split("/")
      .slice(0, -1);
    const folder = dirs.reduce(
      (node, dir) =>
        node.dirs.get(dir) ?? node.dirs.set(dir, { dirs: new Map(), files: [] }).get(dir),
      top,
    );

    folder.files.push(path);
  }

  const render = (folder, prefix) => [
    ...[...folder.dirs].map(
      ([name, child], i) =>
        `subgraph "cluster_${prefix}_${i}" { label=<<B>${esc(name)}/</B>> style="rounded,dashed" color="${C.strong}" fontcolor="${C.dim}" margin=10\n${render(child, `${prefix}_${i}`).join("\n")}\n}`,
    ),
    ...folder.files.map(fileNode),
  ];

  return render(top, unit.replace(/\W/g, "_"));
}

/** Imports minus those a longer path already implies (transitive reduction); the graph has no cycles. */
function reduce(imports) {
  const next = new Map();

  for (const { from, to } of imports) {
    next.set(from, [...(next.get(from) ?? []), to]);
  }

  const reaches = (from, to, skip) => {
    const stack = (next.get(from) ?? []).filter((end) => end !== skip);
    const seen = new Set();

    while (stack.length > 0) {
      const at = stack.pop();

      if (at === to) {
        return true;
      }

      if (!seen.has(at)) {
        seen.add(at);
        stack.push(...(next.get(at) ?? []));
      }
    }

    return false;
  };

  return imports.filter(({ from, to }) => !reaches(from, to, to));
}

/** The shared packages a unit or file imports. */
function usedPackages(model, scope) {
  const used = model.imports
    .filter((i) => (i.from === scope || unitOf(i.from) === scope) && i.to.startsWith("packages/"))
    .map((i) => unitOf(i.to))
    .filter((unit) => unit !== unitOf(scope));

  return unique(used)
    .map((unit) => unit.split("/")[1])
    .join(" · ");
}

/** One edge per pair of ends, their texts merged. */
function collapse(edges) {
  const merged = new Map();

  for (const edge of edges) {
    const key = `${edge.from} ${edge.to}`;
    const found = merged.get(key);

    if (edge.from === edge.to) {
      continue;
    }

    if (found === undefined) {
      merged.set(key, { ...edge });
      continue;
    }

    const more = edge.use && edge.use[0].toLowerCase() + edge.use.slice(1);

    found.use = unique([found.use, more]).join(", ");
    found.tech = unique([found.tech, edge.tech]).join(", ");
  }

  return [...merged.values()];
}

/** The view's dot, its edges by ID (for hover highlights), and the boxes that open another view. */
function graph(nodes, edges, opens) {
  const dot = `digraph architecture {
graph [rankdir=LR newrank=true nodesep=0.5 ranksep=0.8 ${GRAPH}]
node [${NODE}]
edge [${EDGE}]
${nodes.join("\n")}
${edges.map(edgeLine).join("\n")}
}`;
  const links = Object.fromEntries(edges.map((edge) => [edgeId(edge), [edge.from, edge.to]]));

  return { dot, links, opens };
}

function edgeId({ from, to }) {
  return `${from}->${to}`;
}

function boundary(name, summary, lines) {
  const label = `<<B><FONT POINT-SIZE="14">${esc(name)}</FONT></B>${summary ? `   <FONT COLOR="${C.faint}">${esc(summary)}</FONT>` : ""}>`;

  return `subgraph "cluster_${name}" { label=${label} style="rounded,filled" fillcolor="${C.bg}" color="${C.strong}" margin=16\n${lines.join("\n")}\n}`;
}

function edgeLine({ from, to, use, tech, typeOnly }) {
  const id = edgeId({ from, to });
  const text = use ? `label=${edgeLabel(use, tech)}` : "";
  const style = typeOnly ? `style=dashed color="${C.strong}"` : "";

  return `"${from}" -> "${to}" [id="${id}" ${text} ${style}]`;
}

function edgeLabel(use, tech) {
  const technology = tech ? `<BR/><FONT COLOR="${C.faint}">[${esc(tech)}]</FONT>` : "";

  return `<<FONT COLOR="${C.dim}">${esc(use)}</FONT>${technology}>`;
}

/** A box: name, the kind in brackets, then dim lines. */
function card(name, kind, ...lines) {
  const title = `<TR><TD ALIGN="LEFT"><B>${esc(name)}</B>${kind ? ` <FONT COLOR="${C.faint}" POINT-SIZE="10">[${esc(kind)}]</FONT>` : ""}</TD></TR>`;
  const rows = lines
    .filter(Boolean)
    .map((line) => {
      const color = line === "open ›" ? C.grass : C.dim;

      return `<TR><TD ALIGN="LEFT"><FONT COLOR="${color}" POINT-SIZE="10">${wrap(line)
        .map((part) => `${esc(part)}<BR ALIGN="LEFT"/>`)
        .join("")}</FONT></TD></TR>`;
    })
    .join("");

  return `<<TABLE BORDER="0" CELLPADDING="0" CELLSPACING="3">${title}${rows}</TABLE>>`;
}

function personNode(person) {
  return `"${person.id}" [id="${person.id}" label=${card(person.name, "Person", person.summary)} ${PERSON}]`;
}

function storeNode(store) {
  return `"${store.id}" [id="${store.id}" label=${card(store.name, "Datastore", store.summary)} ${STORE}]`;
}

function outsideNode(service) {
  return `"${service.id}" [id="${service.id}" label=${card(service.name, "Outside service", service.summary)} ${EXTERNAL}]`;
}

/** What a level-3 view shows around its files: other apps, the datastore, outside services, people. */
function neighborNode(id) {
  if (isPerson(id)) {
    return personNode(PEOPLE.find((person) => person.id === id));
  }

  if (STORES.some((store) => store.id === id)) {
    return storeNode(thingOf(id));
  }

  if (isOutside(id)) {
    return outsideNode(thingOf(id));
  }

  const label = card(nameOf(id), "Container", "", "open ›");

  return `"${id}" [id="${id}" class="opens" label=${label} ${OPENS} fillcolor="${C.raised}"]`;
}

function sameRank(lines, rank = "same") {
  return `{ rank=${rank}\n${lines.join("\n")}\n}`;
}

function wrap(text, width = 38, max = 3) {
  const lines = [];

  for (const word of text.split(" ")) {
    const last = lines.at(-1);

    if (last !== undefined && `${last} ${word}`.length <= width) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }

  return lines.length > max ? [...lines.slice(0, max - 1), `${lines[max - 1]}…`] : lines;
}

function header(source) {
  return /^\/\*\*\s*(.*?)\s*\*\//.exec(source)?.[1].replaceAll("`", "") ?? "";
}

function isOwn(path) {
  return /^(apps|packages)\/[^/]+\//.test(path);
}

/** The app or package a path is in; undefined for people and services. */
function unitOf(path) {
  return isOwn(path) || /^(apps|packages)\/[^/]+$/.test(path)
    ? path.split("/").slice(0, 2).join("/")
    : undefined;
}

/** An app's or package's box name: its folder. */
function nameOf(unit) {
  return unit.split("/")[1];
}

function viewId(unit) {
  return unit.split("/")[1];
}

function isPerson(id) {
  return PEOPLE.some((person) => person.id === id);
}

function isOutside(id) {
  return OUTSIDE.some((service) => service.id === id);
}

function thingOf(id) {
  return [...STORES, ...OUTSIDE].find((thing) => thing.id === id);
}

function unique(values) {
  return [...new Set(values)];
}

function esc(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// The deployment view (deployment-map.mjs) draws with the same declarations and vocabulary.
export {
  C,
  OUTSIDE,
  STORE,
  boundary,
  card,
  esc,
  graph,
  nameOf,
  outsideNode,
  readModel,
  sameRank,
  unitOf,
};
