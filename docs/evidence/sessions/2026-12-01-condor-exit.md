---
date: 2026-12-01
last_reviewed: 2026-12-02
stages: [Build, Test, Review, Document]
status: Merged and verified on pinned CI
---

# Iron Condor Exit and Receipt Session

## Scope

[Issue #6](https://github.com/vibhav005/backtest-trace/issues/6) implements the
pure NIFTY Iron Condor exit selector and audit receipt. It adds no cohort runner,
UI, storage, worker, network access, alternative legs, partial close, or
fabricated terminal price.

## Implemented contract

- Revalue only the four held contract IDs at synchronized, complete snapshots.
- Close once on the earliest gross target, gross stop, or complete scheduled
  snapshot at or after 15:15 IST and strictly before session close.
- Compare decimal percentages with exact `bigint` rational arithmetic; candidate
  valuations do not incur fees.
- Record all reasons tied at one snapshot and reconcile four entry plus four exit
  fills, brokerage, gross P&L, net P&L, and zero remaining positions.
- Preserve an unresolved opening, calendar outcome, entry decision, series,
  candidate gaps, and cohort halt. A missing future 4-DTE session does not erase
  an earlier target or stop on known data.
- Cache canonical quote, snapshot, contract, and session indexes by immutable
  dataset identity and stop scanning as soon as the trade closes.

## Red-green and verification

The deliberate selector stub produced six failures with:

```text
pnpm exec vitest run src/domain/iron-condor-exit.test.ts
```

The initial implementation made those six pass. Four read-only Codex CLI reviews
used `gpt-6.2-astra` at `high` reasoning. Their findings added regressions for
unavailable/stale DTE results, contextual receipts, held-receipt tampering,
exact and fractional-paise thresholds, evaluation fees, rolled sessions,
strict close, entry-snapshot and leg identity, and the rule that an unavailable
future schedule cannot suppress an earlier price exit. The third bounded pass
added canonical opening-quote, entry-session/window, exact selected-leg count,
and fresh calendar-evidence checks. The fourth pass added canonical ATM,
held-contract expiry, and runtime threshold-type checks. The corrected focused
suite passes 21 tests.

Four final `medium` bounded reviews exercised the error-receipt expiry fallback.
They found and corrected subset, sparse-array, and extra-fill paths that could
infer a session without exactly four canonical held contracts. The last pass
confirmed the invariant: exactly four original fills, four canonical contract
resolutions, and one common expiry. The latest local `pnpm check` passed lint,
strict TypeScript, eight test files with 125 tests, and the production build.
Local Node 25.2.1 differs from required Node 26.13.1, so PR CI is authoritative.

The implementation landed as
[`5058342`](https://github.com/vibhav005/backtest-trace/commit/50583421373cdc624271444bf9092a8f537a460a).
[PR #23](https://github.com/vibhav005/backtest-trace/pull/23) passed its
[pinned-runtime CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46843939839)
before merging as
[`58237b8`](https://github.com/vibhav005/backtest-trace/commit/58237b813a10763618c921f0db460eabb17db702).
The merge closed [Issue #6](https://github.com/vibhav005/backtest-trace/issues/6),
and the resulting [main-branch CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46844908130)
passed the same pinned-runtime gate.

## Artifacts

- [exit selector and receipt](../../../src/domain/iron-condor-exit.ts)
- [exit acceptance tests](../../../src/domain/iron-condor-exit.test.ts)
- [shared immutable option indexes](../../../src/domain/option-index.ts)
- [strategy contract](../../engine/options-strategy-contract.md)
