---
date: 2026-11-30
last_reviewed: 2026-12-01
stages: [Build, Test, Review, Document]
status: Merged and verified implementation session
---

# Iron Condor Entry Session

## Scope

[Issue #5](https://github.com/vibhav005/backtest-trace/issues/5) adds a pure,
dependency-free entry selector for the frozen NIFTY Iron Condor. It adds no exit
trigger, receipt, UI, storage, worker, network, alternative-strike, or partial
basket behavior.

## Contract decisions

- The selector requires a resolved 14-DTE calendar result, not a bare date.
- Eligible snapshots are at or after 09:45 IST and strictly before the supplied
  open session's close, ordered by exact instant and then snapshot ID.
- ATM is the nearest listed strike for the requested expiry and series, with the
  lower strike on a tie.
- The four roles are fixed at ATM -500 PE buy, ATM -400 PE sell, ATM +400 CE
  sell, and ATM +500 CE buy. All share one lot size.
- Quotes must be complete and usable at one snapshot. Existing execution
  primitives apply side-correct prices, adverse adjustment, ticks, and fees.
- Opening gross credit must be positive before brokerage. Invalid candidates are
  recorded and search continues; a held basket blocks another entry.
- Profit target and stop loss are explicit positive ordinary decimal strings.

## Red-green evidence

The focused command was:

```text
pnpm exec vitest run src/domain/iron-condor-entry.test.ts
```

All 13 initial tests failed against the deliberate selector stub. The narrow
implementation made all 13 pass. Exact expiry/series isolation and mandatory
resolved 14-DTE integration increased the focused suite to 15 passing tests.
The synthetic entry oracle hand-reconciles a ₹3,110 gross opening credit for one
50-unit four-leg basket.

The first full `pnpm check`, before the resolved-session API tightening, passed
seven test files with 96 tests plus lint, strict TypeScript, and build.

The first independent review used `gpt-6.2-astra` at `high` reasoning. It found
one P1 and five P2 gaps: a forged resolution could select the wrong session, a
delimiter collision could join a later quote to an earlier snapshot, non-string
settings were coerced, the oracle failed canonical coverage validation, leg
identity was discarded from skip evidence, and the cohort-isolation test did
not discriminate. Seven of 20 focused tests failed before correction. The
corrected suite passed all 20, and a fresh `pnpm check` passed 34 Biome-checked
files, strict TypeScript, seven test files with 102 tests, and build.

The corrected high-reasoning review found one P2 performance defect, two P2
coverage weaknesses, and two P3 fixture weaknesses. Repeated expiry searches
rebuilt the full quote index, while the forged-roll, lower-window, ATM-tie, and
missing-contract cases did not fully distinguish the frozen behavior. A
read-count regression failed before the quote index was memoized by immutable
dataset identity. The strengthened focused suite passed 22 tests; the fresh full
gate passed 34 Biome-checked files, strict TypeScript, seven test files with 104
tests, and build. The relative Markdown link audit passed 39 files.

The final bounded `high` audit reported no PR-blocking defect. It independently
confirmed all 22 focused tests and exercised two distinct expiries selecting
their own snapshots while sharing one quote-index build.

The local host used Node 25.2.1 instead of required Node 26.13.1, so its results
were provisional. The implementation landed in
[`b35cd08`](https://github.com/vibhav005/backtest-trace/commit/b35cd08f43be46ca429f2ee0bff1e426d9d3a9e2).
[PR #21](https://github.com/vibhav005/backtest-trace/pull/21) passed its
[pinned-runtime CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46609307906)
before merging as
[`0d4a701`](https://github.com/vibhav005/backtest-trace/commit/0d4a701bbd6905cca4f4f6d971f40e3690022788).
The merge closed [Issue #5](https://github.com/vibhav005/backtest-trace/issues/5),
and its [main-branch CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46609489556)
passed the same pinned-runtime gate.

## Implemented artifacts

- [entry selector](../../../src/domain/iron-condor-entry.ts) — deterministic
  candidate search, exact leg selection, execution integration, and outcomes;
- [entry tests](../../../src/domain/iron-condor-entry.test.ts) — acceptance and
  boundary coverage; and
- [synthetic oracle](../../../src/fixtures/iron-condor-entry.ts) — project-owned
  chain, synchronized quote, and calendar inputs.
