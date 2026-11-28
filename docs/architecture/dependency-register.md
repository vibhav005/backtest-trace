# Dependency Register

**Status** Active for the project scaffold. Review every new direct dependency.

Backtest Trace keeps its domain engine framework-free. The first scaffold adds
only the application shell and the tools needed to compile, verify, and package
it. Versions are exact in `package.json` and resolved transitives are locked in
`pnpm-lock.yaml`.

| Dependency             |         Version | Licence           | Purpose                                                             |
| ---------------------- | --------------: | ----------------- | ------------------------------------------------------------------- |
| React and React DOM    |          19.3.1 | MIT               | Render the browser interface outside the deterministic domain core. |
| Vite                   |           8.4.0 | MIT               | Local development and static production builds.                     |
| Vite React plugin      |           6.3.0 | MIT               | Compile React JSX through the Vite pipeline.                        |
| TypeScript             |           7.0.2 | Apache-2.0        | Enforce strict types across application and domain boundaries.      |
| Vitest                 |           5.1.2 | MIT               | Run fast unit and integration tests against the Vite module graph.  |
| Biome                  |           2.6.9 | MIT OR Apache-2.0 | Provide one formatter and linter instead of overlapping tools.      |
| React type definitions | 19.3.3 / 19.3.0 | MIT               | Supply compile-time React and DOM types.                            |
| Node type definitions  |         26.6.11 | MIT               | Type the Vite and test configuration running on Node 26.            |

The scaffold intentionally defers ECharts, fast-check, Playwright, axe-core,
IndexedDB wrappers, CSV libraries, and worker helpers. Each must be justified by
the implementation slice that first uses it.

## Runtime and automation

- Node.js `26.13.1` LTS is pinned in `.node-version`; the browser application has
  no Node runtime in production.
- pnpm `11.5.0` is pinned through the package-manager declaration.
- CI actions are pinned to exact commit SHAs with their release tags documented
  inline in the workflow.

Recheck version, licence, maintenance, and necessity before every dependency
change. Record removals as well as additions.
