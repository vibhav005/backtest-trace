---
status: Active GitHub backlog
last_reviewed: 2026-11-28
---

# Delivery Backlog

The initial backlog was published as GitHub issues on 2026-11-28. `B01` through
`B12` remain stable planning identifiers; each heading links to its live issue.

## Dependency map

```text
#1 -> #2
#2 -> #3, #4
#2 + #3 + #4 -> #5 -> #6
#2 + #4 -> #7
#2 + #6 + #7 -> #8 -> #9
#8 + #9 + trader validation -> #10
#3 through #10 -> #11 -> #12
```

## [B01 / #1 · Bootstrap the TypeScript application and CI quality gate](https://github.com/vibhav005/backtest-trace/issues/1)

**Outcome:** A reproducible browser application foundation exists before any
trading behavior is added.

**Acceptance criteria:** Pin Node.js, pnpm, and direct dependencies; configure
React, Vite, strict TypeScript, Biome, and Vitest; add an honest foundation
screen and identity smoke test; run lint, typecheck, test, and build in a
least-privilege CI workflow on the pinned runtime.

**Dependencies:** None.

**Non-goals / evidence:** No strategy, import, storage, or simulated results.
Record the dependency decisions, exact commands, commit, and CI run in the
Build and Test evidence pages.

## [B02 / #2 · Define and validate the canonical market-data model](https://github.com/vibhav005/backtest-trace/issues/2)

**Outcome:** Every strategy consumes deterministic, provenance-aware records
instead of vendor-specific rows.

**Acceptance criteria:** Define dataset, exchange-calendar, contract, option
snapshot, quote, and equity-bar types; preserve decimal strings at import;
validate keys, chronology, sessions, OHLC bounds, ticks, lot sizes, provenance,
and coverage; distinguish a confirmed closure from an unknown date; normalize
valid shuffled rows deterministically; cover failures with synthetic tests.

**Dependencies:** [#1](https://github.com/vibhav005/backtest-trace/issues/1).

**Non-goals / evidence:** No vendor downloader, broker API, or real market data.
Evidence includes validation tests and documented example errors mapped to the
data contract.

## [B03 / #3 · Implement exchange-calendar and DTE resolution](https://github.com/vibhav005/backtest-trace/issues/3)

**Outcome:** Entry and exit sessions are derived without guessing holidays or
future exchange behavior.

**Acceptance criteria:** Calculate 14-DTE and 4-DTE targets in calendar days
from the actual expiry; resolve confirmed closures to the next supplied open
session strictly before expiry; preserve target and resolved dates; report
unknown coverage separately; skip or leave unresolved when no valid fallback
exists; test weekend, holiday, unknown, and no-fallback cases.

**Dependencies:** [#2](https://github.com/vibhav005/backtest-trace/issues/2).

**Non-goals / evidence:** No inferred weekday calendar or network calendar
lookup. Evidence is a hand-auditable synthetic calendar oracle and passing unit
tests.

## [B04 / #4 · Build exact money, fill, slippage, and brokerage primitives](https://github.com/vibhav005/backtest-trace/issues/4)

**Outcome:** Every modeled rupee can be reconciled to deterministic fills and
fees.

**Acceptance criteria:** Represent prices and money as scaled integers; apply
side-correct bid/ask fills, configured adverse adjustment, and outward tick
rounding; charge ₹20 per separately executed leg or equity order; keep a
balanced cash/fill ledger; close a four-leg basket atomically; reproduce the
documented eight-fill, -₹138 net Iron Condor oracle.

**Dependencies:** [#2](https://github.com/vibhav005/backtest-trace/issues/2).

**Non-goals / evidence:** No taxes or charges not frozen in the v1 contract.
Evidence includes the golden ledger, rounding boundary tests, and P&L
reconciliation.

## [B05 / #5 · Implement Iron Condor selection and entry](https://github.com/vibhav005/backtest-trace/issues/5)

**Outcome:** The engine opens only the first valid, complete basket allowed by
the frozen strategy.

**Acceptance criteria:** Search synchronized snapshots from 09:45 IST until
strictly before close; select nearest listed ATM with lower-strike tie-break;
require the exact ±400 short strikes and 100-point wings; require one expiry,
series, lot size, usable quotes, and positive modeled credit; require explicit
positive profit-target and stop-loss percentages, with blank, zero, and negative
values blocked; continue after an invalid candidate; prevent overlapping
positions; record skip reasons.

**Dependencies:** [#2](https://github.com/vibhav005/backtest-trace/issues/2),
[#3](https://github.com/vibhav005/backtest-trace/issues/3), and
[#4](https://github.com/vibhav005/backtest-trace/issues/4).

**Non-goals / evidence:** No alternative strikes, partial baskets, invented
quotes, or exit behavior. Evidence includes complete, missing-leg, invalid-credit,
ATM tie, and end-of-session tests.

## [B06 / #6 · Implement Iron Condor exits and audit receipts](https://github.com/vibhav005/backtest-trace/issues/6)

**Outcome:** An opened basket closes once under the first qualifying rule, or
remains explicitly unresolved.

**Acceptance criteria:** Revalue the held contract IDs only at complete
snapshots; apply gross profit-target, gross stop-loss, then scheduled 4-DTE exit
at the first complete snapshot at or after 15:15 IST; record all reasons tied at
one snapshot but execute one close; retain unresolved open positions and stop
the cohort when exit coverage is insufficient; produce a complete event receipt.

**Dependencies:** [#5](https://github.com/vibhav005/backtest-trace/issues/5).

**Non-goals / evidence:** No leg substitution, partial close, or fabricated
terminal price. Evidence includes target, stop, tied-trigger, time-exit,
missing-leg, and unresolved golden scenarios.

## [B07 / #7 · Implement the long-only EMA 20/50 engine](https://github.com/vibhav005/backtest-trace/issues/7)

**Outcome:** Equity runs reproduce the frozen crossover strategy without
look-ahead or accidental short selling.

**Acceptance criteria:** SMA-seed both EMAs; use completed closes and strict
crosses; enter long on the bullish cross and return to flat on the bearish
cross; fill at the next expected bar's observed open; size whole shares within
the fixed allocation including brokerage; report unfilled signals and open
terminal positions; pass the documented EMA and -₹240 round-trip oracles.

**Dependencies:** [#2](https://github.com/vibhav005/backtest-trace/issues/2) and
[#4](https://github.com/vibhav005/backtest-trace/issues/4).

**Non-goals / evidence:** No short equity positions, same-close fills, adjusted
execution series, or additional indicators. Evidence includes no-look-ahead,
precision, allocation-boundary, and missing-next-open tests.

## [B08 / #8 · Add local import, synthetic demo data, and worker execution](https://github.com/vibhav005/backtest-trace/issues/8)

**Outcome:** A user can validate and replay permitted local data without
uploading it or freezing the interface.

**Acceptance criteria:** Provide a versioned local import path into the canonical
model; ship only deterministic synthetic demonstration fixtures; show coverage
and structural errors before replay; run normalization and simulation through a
Web Worker with typed progress, success, and failure messages; prove identical
input and configuration produce identical output.

**Dependencies:** [#2](https://github.com/vibhav005/backtest-trace/issues/2),
[#6](https://github.com/vibhav005/backtest-trace/issues/6), and
[#7](https://github.com/vibhav005/backtest-trace/issues/7).

**Non-goals / evidence:** No broker login, data purchase, server upload, or
redistributed exchange data. Evidence includes import integration tests, fixture
provenance, worker tests, and a privacy check.

## [B09 / #9 · Persist local run history and export an audit package](https://github.com/vibhav005/backtest-trace/issues/9)

**Outcome:** A result can be reopened and independently traced to its inputs and
assumptions.

**Acceptance criteria:** Store opted-in run records in IndexedDB; version stored
records; retain dataset identity and digest, provenance, configuration, engine
version, coverage, events, fills, fees, summary, and completion state; export a
portable audit package; fail clearly on unsupported or corrupt stored records;
allow users to delete local history.

**Dependencies:** [#8](https://github.com/vibhav005/backtest-trace/issues/8).

**Non-goals / evidence:** No cloud account, synchronization, or invisible
telemetry. Evidence includes storage migration/error tests and an exported
synthetic receipt reconciled to its ledger.

## [B10 / #10 · Build the investigation-focused product experience](https://github.com/vibhav005/backtest-trace/issues/10)

**Outcome:** The intended trader can configure a run and explain its result
without assistance.

**Acceptance criteria:** Implement the validated low-fidelity flow for data
quality, strategy setup, progress, summary, event timeline, ledger, assumptions,
and export; keep equity, weekly options, and monthly options runs visibly
separate; cover empty, no-trade, validation-error, failed, incomplete, and
unresolved states; support keyboard use, narrow screens, reduced motion,
non-color status cues, and table alternatives for material charts.

**Dependencies:** [#8](https://github.com/vibhav005/backtest-trace/issues/8),
[#9](https://github.com/vibhav005/backtest-trace/issues/9), and recorded
intended-trader validation of the low-fidelity flow.

**Non-goals / evidence:** No live trading dashboard or decorative metrics.
Evidence includes critical-journey browser tests, accessibility checks, and a
recorded usability walkthrough.

## [B11 / #11 · Complete release-quality testing, review, and documentation](https://github.com/vibhav005/backtest-trace/issues/11)

**Outcome:** The release candidate has durable proof for correctness,
limitations, privacy, and maintainability.

**Acceptance criteria:** Run unit, golden, property, integration, browser,
accessibility, performance, type, build, and documentation-link checks; perform
an adversarial missing-data run; complete independent Codex, security/privacy,
and dependency/licence reviews; resolve or explicitly accept every finding;
align setup, methodology, architecture, limitations, ADRs, glossary, and
AGENTS.md with the implemented behavior; decide and record the repository
licence before release.

**Dependencies:** [#3](https://github.com/vibhav005/backtest-trace/issues/3)
through [#10](https://github.com/vibhav005/backtest-trace/issues/10).

**Non-goals / evidence:** No unsupported accuracy or investment-performance
claims. Evidence links to fresh CI output, review findings and resolutions, the
human-checked ledgers, and the exact release-candidate commit.

## [B12 / #12 · Ship, automate, tag, and prepare the submission](https://github.com/vibhav005/backtest-trace/issues/12)

**Outcome:** Judges receive a public, runnable, reproducible project and a
complete evidence pack before 2026-12-28 in Asia/Kolkata.

**Acceptance criteria:** Deploy the static demo or publish a runnable release;
configure the production base path for the chosen host; run production smoke
checks; automate the chosen release path with least privilege; add a useful
scheduled smoke or maintenance check; protect secrets and ensure only synthetic
data ships; tag the verified source; rehearse the judge journey; audit every
evidence claim; publish repository, evidence-pack, and live/release links.

**Dependencies:** [#11](https://github.com/vibhav005/backtest-trace/issues/11).

**Non-goals / evidence:** No merge or release while required gates are failing.
Evidence includes the tag, deployment/release URL, workflow runs, smoke result,
submission checklist, and final lifecycle ledger.
