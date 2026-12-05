# Repository Guidelines

## Product Boundary

Backtest Trace is an explainable strategy-backtesting research tool, not a
broker, signal service, or source of investment advice. Version one contains two
independent playbooks: a NIFTY Iron Condor replay and a long-only EMA 20/50
equity backtest. Preserve the assumptions and limitations recorded under `docs/`.

## Source of Truth

Read `docs/index.md`, the relevant strategy contract in `docs/engine/`, and applicable ADRs before changing behavior. A behavioral decision belongs in the PRD, a strategy contract, or an ADR—not only in code or chat. Keep documentation links relative and update `Last reviewed` when meaning changes.

## Engineering Rules

- Keep the simulation core deterministic and independent of React, storage, files, and network clients.
- Never let a strategy read observations later than its decision timestamp.
- Use exact scaled integers for money and price ticks. Floating point is allowed for indicators only, with explicit tolerances.
- Treat a four-leg Condor atomically. Never invent a missing quote or silently substitute a strike.
- Keep weekly and monthly options experiments separate in v1.
- Write a failing behavioral test before implementing or changing behavior.
- Use synthetic fixtures in tests and public evidence. Never commit imported market data, credentials, tokens, customer data, or a trader's private records.
- Add a dependency only when the ticket requires it, its license is compatible, and the PR explains why the platform or existing stack is insufficient.

## Workflow and Verification

Work in narrowly scoped branches and PRs. State the governing requirement, tests run, limitations, and documentation changed. Update the relevant page under `docs/evidence/` with real artifact links; never claim an unperformed test or review.

Use Node.js `26.13.1` LTS and pnpm `11.5.0`. Install with
`pnpm install --frozen-lockfile`. Run the application with `pnpm dev`.

Before handing off a change, run the applicable commands:

- `pnpm lint` checks formatting, imports, and lint rules with Biome.
- `pnpm typecheck` checks strict TypeScript without emitting files.
- `pnpm test` runs the Vitest suite once.
- `pnpm test:property`, `pnpm test:golden`, and `pnpm test:integration` expose
  generated invariants, arithmetic oracles, and cross-module release checks.
- `pnpm test:browser` runs the real Chrome investigation journey; set `CHROME_PATH`
  when Chrome is not installed at a detected standard path.
- `pnpm check:docs`, `pnpm check:privacy`, and `pnpm check:licenses` verify
  documentation targets, tracked-data boundaries, and installed package licences.
- `pnpm build` typechecks and produces the static bundle.
- `pnpm check:bundle` enforces production asset and source-map budgets.
- `pnpm check` runs the complete release gate in CI order.

The local machine may have a different Node version; an engine warning is not a
release pass. CI on the pinned Node version is the authoritative release check.
