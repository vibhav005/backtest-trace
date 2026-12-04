# 2026-12-03 · Local History and Audit Package

## Scope

[Issue #9](https://github.com/vibhav005/backtest-trace/issues/9) adds the
storage boundary only: versioned run receipts, deterministic portable export,
explicit IndexedDB persistence, validation on reopen, and deletion. It adds no
cloud account, synchronization, telemetry, raw market-data persistence, or UI.

## Red-green sequence

Four focused suites were written first. Their first run failed because
`run-record`, `audit-package`, `history`, and `indexeddb` did not exist. The
implemented boundary now has 33 focused storage tests. Review-driven regressions
exercise nested-data privacy, fill ownership, trade chronology, complete Condor
baskets, modeled costs, coverage invariants, lifecycle evidence, and failure
settings. The recorded first run failed at module resolution before Vitest could
enumerate individual cases.

The tests use only project-owned synthetic demonstrations and an injected
in-memory store. They cover explicit opt-in writes, newest-first reopening,
delete and clear, database-v1 store creation, unsupported and corrupt values,
deterministic export, exact-integer round trips, and a Condor package whose
eight fills reconcile independently to its fee and net summary.

## Local verification

On Node 25.2.1 with pnpm 11.5.0, `pnpm check` passed Biome, strict TypeScript,
18 test files with 196 tests, and the Vite production build. The implementation
landed as
[`82c8e55`](https://github.com/vibhav005/backtest-trace/commit/82c8e55572faf1c94e4e1c3d135195fe9fd37ff4), and
[PR #29](https://github.com/vibhav005/backtest-trace/pull/29) passed its
[pinned Node 26.13.1 CI](https://github.com/vibhav005/backtest-trace/actions/runs/47268097641)
before merging as
[`8974c06`](https://github.com/vibhav005/backtest-trace/commit/8974c062a60826d99be132ff047aeddce10d2a58).
[Issue #9](https://github.com/vibhav005/backtest-trace/issues/9) closed with
the merge.

The merge commit's
[main-branch CI run](https://github.com/vibhav005/backtest-trace/actions/runs/47268195047)
initially failed a pre-existing Vite watcher assertion at
`tests/vite-config.test.ts:161`; all Issue #9 storage tests passed in that
attempt. Rerunning the unchanged failed job passed lint, strict TypeScript, all
196 tests, and the production build on Node 26.13.1. This evidence records both
attempts rather than presenting the rerun as a first-attempt pass.

## Capability and model record

Codex's current configured model performed the contract design, test-first
implementation, documentation, and direct diff audit. The exact model ID and
reasoning setting were not exposed, so neither is inferred.

A separate read-only Codex CLI review used `gpt-6.2-astra` at `high` reasoning.
It found four P1 receipt-integrity gaps, six P2 storage/portability/documentation
gaps, and two P3 evidence gaps. The corrections bind settings, events, fills,
fees, realized P&L, completion state, coverage, and the strategy receipt; reuse
the domain ledger validator; reject raw undeclared and nonportable values; keep
blocked database opens pending; and correct the evidence claims. Sixteen focused
tests passed after those corrections. A second high-reasoning review then found
three P1 and six P2 gaps in nested schema projection, fill ownership, atomic
basket reconciliation, failure-setting provenance, coverage validation, and the
equity fixture. Those findings received six additional focused tests and narrow
corrections. A third high-reasoning review found three P1, nine P2, and one P3
follow-up across nested receipt projection, one-to-one basket reversal, trade
chronology, signal ownership, separate entry/exit cash reconciliation, cost
assumptions, blocked settings, worker projection, derived diagnostics, coverage
counts, session evidence, lifecycle reasons, and evidence wording. Those findings
now have narrow validation and regression coverage. A clean verification verdict
is pending. A fourth high-reasoning review found four P1 and six P2 follow-ups.
The final corrections compare equivalent fill timestamps by instant, reconcile
diagnostic paths across canonical sorting, validate complete equity signals,
enforce atomic Condor basket timing and sides, bind selected legs, reconcile
unresolved opening credit, require series attribution, validate 14-DTE/4-DTE
session arithmetic, require no-trade evidence, and index filled signals once.
No later independent review returned a clean verdict, so this session does not
claim one. The reviewed corrections, merged PR, issue closure, and pinned-runtime
verification are complete.

## Known boundary

The native IndexedDB adapter is exercised through its schema-upgrade seam; the
repository behavior is tested with an in-memory store because Node does not
provide IndexedDB. Browser controls and end-to-end persistence checks belong to
the product-experience slice.
