---
status: In progress
last_reviewed: 2026-12-04
---

# 03 — Build

[Evidence index](index.md)

After sponsor approval of the v1 PRD, branch `chore/project-scaffold` introduced
the TypeScript, React, Vite, Vitest, and Biome application foundation. It includes
an honest project-identity screen, initial module boundaries, pinned direct
dependencies, and CI configuration. The exact scope is recorded in the
[scaffold session](sessions/2026-11-28-scaffold.md).
The slice is tracked by [GitHub issue #1](https://github.com/vibhav005/backtest-trace/issues/1).

No strategy, simulation, portfolio, or persistence behavior is implemented. The
first post-foundation slice, tracked by
[issue #2](https://github.com/vibhav005/backtest-trace/issues/2), adds the
canonical market-data types, pure validator and normalizer, exact decimal
checks, explicit calendar lookup, and an original synthetic fixture. Its
[implementation session](sessions/2026-11-30-canonical-data.md) records the
test-first boundary and non-goals.

The foundation's final test correction landed in
[`b44f089`](https://github.com/vibhav005/backtest-trace/commit/b44f0898eb829f75942bd182405271bd7f608df4),
whose pinned-runtime [pull-request CI](https://github.com/vibhav005/backtest-trace/actions/runs/46177795545)
passed. [PR #13](https://github.com/vibhav005/backtest-trace/pull/13) merged as
[`0cc4273`](https://github.com/vibhav005/backtest-trace/commit/0cc4273e97689e41b0febca1878d9d7af0e1decb),
and the resulting [main-branch CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46177867947)
also passed. The merge closed
[GitHub issue #1](https://github.com/vibhav005/backtest-trace/issues/1).

The canonical-data implementation landed as
[`46becf0`](https://github.com/vibhav005/backtest-trace/commit/46becf0ad89c82de83df7d7e78e2cfe9d5a85548).
[PR #15](https://github.com/vibhav005/backtest-trace/pull/15) merged it into
`main` as
[`5b6d774`](https://github.com/vibhav005/backtest-trace/commit/5b6d774ec9b992b9906e8b19be76ded9e4bb0b04),
closing [issue #2](https://github.com/vibhav005/backtest-trace/issues/2).
The resulting [main-branch CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46375344167)
passed on the pinned runtime.

[Issue #3](https://github.com/vibhav005/backtest-trace/issues/3) added a
test-first implementation of calendar-day target calculation and supplied-session
resolution. The pure domain module reports resolved, unknown-coverage, and
no-fallback outcomes from a hand-auditable synthetic oracle. The implementation
landed as
[`1b8dfa9`](https://github.com/vibhav005/backtest-trace/commit/1b8dfa953bf74242fdea0a5124ad9a19ba0b5388).
[PR #17](https://github.com/vibhav005/backtest-trace/pull/17) merged it as
[`52c897f`](https://github.com/vibhav005/backtest-trace/commit/52c897f51b2716dbaa717bbebe150bb4c3131326),
closing the issue. The resulting
[main-branch CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46395772350)
passed on the pinned runtime. Its
[implementation session](sessions/2026-11-30-calendar-dte.md) records the scope,
red/green sequence, reviews, and durable proof.

[Issue #4](https://github.com/vibhav005/backtest-trace/issues/4) added a
test-first implementation of exact paise parsing, side-correct option fills,
configurable adverse basis points, per-order brokerage, atomic four-leg open and
close validation, and deterministic cash/position reconciliation. The
[execution module](../../src/domain/execution.ts) and executable
[golden ledger oracle](../../src/domain/execution.test.ts) reproduce eight fills,
₹22 gross P&L, ₹160 brokerage, -₹138 net P&L, and zero open positions. The
[implementation session](sessions/2026-11-30-money-execution.md) records the
red/green and independent-review sequence. The implementation landed as
[`1cc9cc3`](https://github.com/vibhav005/backtest-trace/commit/1cc9cc38e75525a741ccde53e9b8f5e478f98540).
[PR #19](https://github.com/vibhav005/backtest-trace/pull/19) merged it as
[`03e5b13`](https://github.com/vibhav005/backtest-trace/commit/03e5b13b7e121bd020745684441a642e5d2edb63),
closing the issue. Its pull-request and main-branch checks passed on the pinned
runtime.

[Issue #5](https://github.com/vibhav005/backtest-trace/issues/5) added a
test-first implementation of Iron Condor entry selection. The pure selector
requires a resolved 14-DTE session, searches synchronized snapshots from 09:45
until strictly before close, selects the exact four contracts, delegates fills
to the execution primitive, and preserves candidate skip reasons. Its original
[synthetic oracle](../../src/fixtures/iron-condor-entry.ts) contains no market
data. Two high-reasoning reviews were corrected and the final bounded audit
reported no PR-blocking defect. The implementation landed as
[`b35cd08`](https://github.com/vibhav005/backtest-trace/commit/b35cd08f43be46ca429f2ee0bff1e426d9d3a9e2).
[PR #21](https://github.com/vibhav005/backtest-trace/pull/21) merged it as
[`0d4a701`](https://github.com/vibhav005/backtest-trace/commit/0d4a701bbd6905cca4f4f6d971f40e3690022788),
closing the issue. Its pull-request and main-branch checks passed on the pinned
runtime.

[Issue #6](https://github.com/vibhav005/backtest-trace/issues/6) added the
test-first Iron Condor exit selector and complete eight-fill receipt. It closes
the exact held basket once, preserves tied reasons, retains unresolved state,
and uses shared immutable indexes. The implementation landed as
[`5058342`](https://github.com/vibhav005/backtest-trace/commit/50583421373cdc624271444bf9092a8f537a460a).
[PR #23](https://github.com/vibhav005/backtest-trace/pull/23) merged it as
[`58237b8`](https://github.com/vibhav005/backtest-trace/commit/58237b813a10763618c921f0db460eabb17db702),
closing the issue. Its pull-request and main-branch checks passed on the pinned
runtime. The [implementation session](sessions/2026-12-01-condor-exit.md)
records the red/green sequence, review corrections, and durable proof.

## Proof required

- small, reviewable commits or PRs linked to PRD acceptance criteria;
- red-green-refactor evidence for each behavior slice;
- module/interface changes and related ADR updates;
- screenshots or recordings only when they prove user-visible behavior; and
- a running change log of scope decisions and known limitations.

Each slice must leave the repository buildable and tested. Generated output,
credentials, and licensed market data must remain untracked.

**Gate status:** In progress; ten checkpoints through the investigation desk
are merged and verified on pinned CI.

[Issue #7](https://github.com/vibhav005/backtest-trace/issues/7) added a
test-first long-only EMA 20/50 engine and project-owned synthetic oracle. The
pure module SMA-seeds both indicators, detects strict completed-close crosses,
resolves only the exact next expected open, sizes whole shares inside allocation
and brokerage, and retains unfilled or terminal-open state. The [implementation
session](sessions/2026-12-02-equity-ema.md) records its red/green sequence,
review corrections, merge, issue closure, and pinned-runtime proof. The
implementation landed as
[`6d67f7e`](https://github.com/vibhav005/backtest-trace/commit/6d67f7e7cd72d18a7625ff3da53b433f0f4c95d7),
and [PR #25](https://github.com/vibhav005/backtest-trace/pull/25) merged it as
[`1c841d0`](https://github.com/vibhav005/backtest-trace/commit/1c841d0cd8c7b329bb2355eaed9710ae41c1f29d).

[Issue #8](https://github.com/vibhav005/backtest-trace/issues/8) added a local,
test-first canonical JSON adapter, deterministic coverage report, two
project-owned public demos, and a typed native-worker path for both replay
engines. The implementation landed as
[`c2c8406`](https://github.com/vibhav005/backtest-trace/commit/c2c840654207cb217589b7622ea2affc1ecd09b5),
and [PR #27](https://github.com/vibhav005/backtest-trace/pull/27) merged it as
[`64db49b`](https://github.com/vibhav005/backtest-trace/commit/64db49b2d7c526354cea08ef18915123c6b4d79c).
The [implementation session](sessions/2026-12-03-local-import-worker.md) records
the red/green sequence, audit corrections, review limitation, issue closure, and
pinned-runtime proof.

[Issue #9](https://github.com/vibhav005/backtest-trace/issues/9) added a
test-first storage boundary: a versioned receipt builder, explicit history
repository, native IndexedDB adapter, and deterministic audit-package codec.
The implementation landed as
[`82c8e55`](https://github.com/vibhav005/backtest-trace/commit/82c8e55572faf1c94e4e1c3d135195fe9fd37ff4), and
[PR #29](https://github.com/vibhav005/backtest-trace/pull/29) merged it as
[`8974c06`](https://github.com/vibhav005/backtest-trace/commit/8974c062a60826d99be132ff047aeddce10d2a58).
The [implementation session](sessions/2026-12-03-local-history-audit.md) records
the red/green sequence, review corrections and limitation, issue closure, and
pinned-runtime proof including the main-CI rerun.

[Issue #10](https://github.com/vibhav005/backtest-trace/issues/10) added a
test-first investigation desk joining the existing import, worker,
strategy, exact-money, storage, and audit-package boundaries. It presents
weekly options, monthly options, and equity separately; exposes validation,
progress, empty, failed, cancelled, no-trade, incomplete, and unresolved
states; and adds semantic timelines and responsive evidence without a new
dependency. The implementation landed as
[`f941480`](https://github.com/vibhav005/backtest-trace/commit/f941480810d53238733515a965eabab75e43fec7), and
[PR #31](https://github.com/vibhav005/backtest-trace/pull/31) merged it as
[`ab2a30c`](https://github.com/vibhav005/backtest-trace/commit/ab2a30c25a86c1e09b4d1b0c3cdd3a35d5b6d1b3).
The [implementation session](sessions/2026-12-04-investigation-desk.md) records
the red-green sequence, four review passes, issue closure, and pinned-runtime
proof.
