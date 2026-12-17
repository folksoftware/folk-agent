/**
 * Architecture rules (part of `pnpm check`) and resolve options; the docs app's Architecture page draws its JSON output.
 * @type {import("dependency-cruiser").IConfiguration}
 */
export default {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "Import cycles make modules impossible to reason about in isolation.",
      from: {},
      to: { circular: true },
    },
    {
      name: "packages-not-to-apps",
      severity: "error",
      comment: "Shared packages never import apps, so the daemon and every client can use them.",
      from: { path: "^packages/" },
      to: { path: "^apps/" },
    },
    {
      name: "apps-not-to-other-apps",
      severity: "error",
      comment: "Apps are independent hosts; shared code belongs in a package.",
      from: { path: "^apps/([^/]+)/" },
      to: { path: "^apps/", pathNot: "^apps/$1/" },
    },
    {
      name: "packages-through-front-door",
      severity: "error",
      comment: "Packages are used only through their front door, src/index.ts.",
      from: { path: "^(apps|packages)/([^/]+)/" },
      to: { path: "^packages/", pathNot: ["^packages/$2/", "^packages/[^/]+/src/index\\.ts$"] },
    },
    {
      name: "libraries-through-adapters",
      severity: "error",
      comment:
        "Only the adapter packages import @earendil-works libraries, so each can be replaced by our own.",
      from: { pathNot: "^packages/(link|runtime|models|tui|mcp)/" },
      to: { path: "@earendil-works/" },
    },
    {
      name: "not-to-unresolvable",
      severity: "error",
      comment: "Every import must resolve to a file or package.",
      from: {},
      to: { couldNotResolve: true },
    },
    {
      name: "no-undeclared-npm",
      severity: "error",
      comment: "Every npm import is declared in the importing workspace package's package.json.",
      from: {},
      to: { dependencyTypes: ["npm-no-pkg", "npm-unknown"] },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    // The docs build `pnpm publish:docs` leaves behind is not source.
    exclude: { path: "/\\.vercel/" },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      mainFields: ["module", "main", "types", "typings"],
    },
  },
};
