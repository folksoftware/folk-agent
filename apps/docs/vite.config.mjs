/** Vite: draws the architecture and deployment views per request, or once into the build (needs Graphviz and Docker). */

import { execFile } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { architectureViews } from "./architecture-map.mjs";
import { deploymentView } from "./deployment-map.mjs";

const run = promisify(execFile);
const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const BUFFER = 64 * 1024 * 1024;

async function architecture() {
  const views = architectureViews(await cruise(), ROOT);
  const drawn = await Promise.all(
    Object.entries(views).map(async ([id, { dot, ...view }]) => [
      id,
      { ...view, svg: await draw(dot) },
    ]),
  );

  return { views: Object.fromEntries(drawn) };
}

async function deployment() {
  const [modules, compose] = await Promise.all([cruise(), composeConfig()]);
  const { dot, links } = deploymentView(modules, compose, ROOT);

  return { svg: await draw(dot), links };
}

async function cruise() {
  const depcruise = join(ROOT, "node_modules/.bin/depcruise");
  const args = ["apps", "packages", "--config", ".dependency-cruiser.mjs", "-T", "json"];
  const { stdout } = await run(depcruise, args, { cwd: ROOT, maxBuffer: BUFFER });

  return JSON.parse(stdout);
}

/** compose.yaml as Docker Compose reads it, without reading the env files: no secrets. */
async function composeConfig() {
  const args = ["compose", "config", "--no-env-resolution", "--no-interpolate", "--format", "json"];
  const { stdout } = await run("docker", args, { cwd: ROOT, maxBuffer: BUFFER });

  return JSON.parse(stdout);
}

async function draw(dot) {
  const layout = run("dot", ["-Tsvg"], { maxBuffer: BUFFER });

  layout.child.stdin.end(dot);

  const { stdout } = await layout;

  return stdout.slice(stdout.indexOf("<svg"));
}

export default {
  plugins: [
    {
      name: "architecture",
      configureServer(server) {
        server.middlewares.use("/architecture.json", (_req, res, next) => {
          architecture().then((map) => {
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify(map));
          }, next);
        });
        server.middlewares.use("/deployment.json", (_req, res, next) => {
          deployment().then((view) => {
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify(view));
          }, next);
        });
      },
      async generateBundle() {
        const [map, view] = await Promise.all([architecture(), deployment()]);

        this.emitFile({
          type: "asset",
          fileName: "architecture.json",
          source: JSON.stringify(map),
        });
        this.emitFile({ type: "asset", fileName: "deployment.json", source: JSON.stringify(view) });
      },
    },
  ],
};
