# Implementation Module Map

**Status** Release-candidate implementation

**Last reviewed** 2026-12-04

Backtest Trace is a static React application around a framework-free deterministic
core. Imports and receipt construction cross native worker boundaries; the core
does not read files, browser state, clocks, or networks.

| Path | Responsibility |
| --- | --- |
| `src/domain/market-data.ts` | Canonical schema and market-data types. |
| `src/domain/calendar.ts` | Explicit session lookup and calendar-day DTE resolution. |
| `src/domain/money.ts` and `execution.ts` | Exact paise parsing, modeled fills, atomic baskets, positions, and ledger summaries. |
| `src/domain/option-index.ts` | Reusable deterministic indexes for contracts, sessions, snapshots, and quotes. |
| `src/domain/iron-condor-entry.ts` | Exact four-leg selection and the 14-DTE entry decision. |
| `src/domain/iron-condor-exit.ts` | Target, stop, scheduled exit, and unresolved-position evidence. |
| `src/domain/equity-ema.ts` | Fixed-point EMA 20/50 signals and next-open long-only execution. |
| `src/import/` | Canonical JSON parsing, validation, normalization, diagnostics, and coverage. |
| `src/worker/` | Typed import/replay protocol, browser worker client, and runtime bridge. |
| `src/storage/` | Versioned receipts, opt-in IndexedDB history, and deterministic audit packages. |
| `src/ui/investigation.ts` | UI-facing validation, formatting, coverage, and receipt projection helpers. |
| `src/ui/App.tsx` | Investigation-desk state, worker lifecycles, history controls, and rendering. |
| `src/ui/*-worker.ts` | Dedicated coverage and receipt construction workers. |
| `src/fixtures/` | Project-owned synthetic demonstrations and hand-reconcilable oracles. |
| `tests/` | Release properties, integration, browser, and Vite privacy checks. |
| `scripts/` | Documentation, privacy, licence, and bundle release gates. |

## Placing a run

1. `App.tsx` loads a fresh synthetic fixture or reads user-selected canonical JSON.
2. The import worker validates and normalizes the dataset, then returns coverage.
3. The selected replay request crosses the typed worker protocol.
4. The appropriate pure engine resolves decisions and exact modeled fills.
5. The receipt worker binds settings, provenance, coverage, events, and ledger.
6. The UI renders the result; saving is explicit, and export omits raw market data.

The options UI executes one selected expiry per run. Weekly and monthly drafts
remain independent; multi-expiry portfolio orchestration is not implemented.

[Architecture](overview.md) · [Test matrix](../qa/release-test-matrix.md)
