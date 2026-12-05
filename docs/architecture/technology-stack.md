# Technology Stack

**Status** Approved v1 baseline. Foundation, canonical data, deterministic
engines, local JSON import, synthetic demonstrations, the native replay worker,
and the local history/audit boundary are implemented.

Backtest Trace is a static, browser-first application. V1 needs no backend,
account system, broker connection, hosted database, or paid service. Current
direct versions and their purposes are recorded in the dependency register.

| Area | Choice | Reason |
| --- | --- | --- |
| Language | TypeScript in strict mode | One typed language across the engine, import pipeline, worker, and UI. |
| Application | React with Vite | Fast local feedback and a small static production bundle. React stays outside the deterministic simulation core. |
| Domain engine | Framework-free TypeScript | Pure functions receive canonical data and run settings; no file, browser, clock, storage, or network access. |
| Background work | Native Web Workers | Imports and replay do not block interaction, without adding a worker framework. |
| Local data | File API and IndexedDB | User imports remain on the device; exported audit bundles are the portable record. |
| Money | Integer paise with `bigint` | Exact fills, fees, cash flows, and rational threshold comparisons without floating-point drift. |
| Interface | Semantic HTML and custom CSS tokens | A purpose-built investigation desk instead of a generic dashboard or component-template aesthetic. |
| Result presentation | Semantic timelines, metrics, and tables | The release avoids a chart dependency; every material value remains keyboard-readable text or table content. |
| Unit and integration tests | Vitest | Fast TypeScript tests for domain and import boundaries. |
| Generative properties | Deterministic seeded Vitest cases | Exercise arithmetic, cost monotonicity, and row-order invariants without another runtime dependency. |
| Browser testing | Installed Chrome through the DevTools Protocol | Verify the critical journey, export, semantic names, keyboard focus, reduced motion, and narrow-screen overflow without a browser-test dependency. |
| Code quality | TypeScript compiler and Biome | Type checking plus one formatter/linter rather than overlapping tools. |
| Package management | pnpm with a committed lockfile | Reproducible installs and explicit dependency changes. |
| CI and hosting | GitHub Actions and GitHub Pages | Public, reproducible checks and static hosting with no application hosting fee. |
| Documentation | Versioned Markdown under `docs/` | Product, architecture, engine rules, decisions, and evidence evolve beside the code. |

## Implemented module boundaries

```text
src/domain/       canonical data, calendar/DTE, money, fills, ledger, Condor replay, and equity EMA replay
src/import/       canonical validation, versioned local JSON import, and coverage reporting
src/worker/       native worker factory plus typed import and replay messages
src/storage/      versioned receipts, opt-in IndexedDB history, and deterministic audit import/export
src/ui/           React screens and the project-specific visual system
src/fixtures/     project-owned canonical, DTE, Condor, equity, and public-demo fixtures
tests/            release properties, missing-data integration, Vite privacy, and real-Chrome journey
scripts/          documentation, privacy, licence, and production-bundle release gates
```

Dependencies are added only for the slice that uses them, after checking their
licence and maintenance state. Private market data, credentials, and broker
exports never enter the public build or test fixtures. See the
[dependency register](dependency-register.md), [architecture overview](overview.md),
and [browser-first ADR](adr/0001-browser-first-local-data.md).
