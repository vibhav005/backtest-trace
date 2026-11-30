---
date: 2026-11-30
last_reviewed: 2026-11-30
stages: [Build, Test, Review, Document, Automate]
status: Merged checkpoint
---

# Calendar and DTE Resolution Session

## Scope

[Issue #3](https://github.com/vibhav005/backtest-trace/issues/3) adds a pure,
dependency-free domain resolver for calendar-day targets and supplied NSE
sessions. It implements the frozen 14-DTE entry and 4-DTE exit plan without
adding contract selection, quotes, fills, P&L, UI, files, storage, or network
calendar access.

## Contract decisions

- Target dates subtract calendar days from the actual expiry date.
- An open target resolves without a roll; a confirmed closure scans forward one
  supplied date at a time to the first open session strictly before expiry.
- An absent target or scan date returns `unknown-coverage` immediately rather
  than treating the date as a closure or jumping to a later record.
- Exhausting confirmed closures before expiry returns `no-fallback`.
- Every result preserves requested DTE and target date. Successful results also
  preserve resolved date and actual DTE.
- Entry failures return `skip`; exit failures return `unresolved`.
- `rolled` is true only when a different open session resolves successfully.
- A confirmed-closed expiry and an unrepresentable target date are rejected.

## Red-green evidence

The focused command was:

```text
pnpm exec vitest run src/domain/calendar.test.ts
```

Against a deliberate resolver stub, all seven initial behavior tests failed.
Input-boundary cases were then added before implementation. After the narrow
implementation, the focused suite passed one file and 11 tests. The oracle
covers direct 14/4-DTE resolution, a holiday roll, a weekend roll, unknown
target coverage, unknown coverage after a closure, no fallback for entry and
exit, leap-year arithmetic, malformed expiry input, and invalid DTE values.

The first `pnpm check` stopped at two formatter differences before type checking.
After only those mechanical corrections, a fresh `pnpm check` passed:

- Biome checks for 27 files;
- strict TypeScript;
- four test files and 57 tests; and
- the Vite production build.

An independent `gpt-6.2-astra` review at `high` reasoning used:

```text
codex review -c model=gpt-6.2-astra -c review_model=gpt-6.2-astra -c model_reasoning_effort=high --uncommitted
```

It found two P2 and two P3 gaps: a confirmed-closed expiry could resolve, failed
roll attempts reported `rolled: true`, a very large valid integer produced a
malformed audit date, and the success oracle lacked an explicit expiry session
and contract. Regression tests reproduced six failures across those behaviors.
After narrow corrections, the focused suite passed 13 tests and a fresh
`pnpm check` passed four files with 59 tests plus lint, strict TypeScript, and the
production build.

A corrected high-reasoning review found one P2 performance issue and one P3
oracle issue. A new regression first failed because the resolver rebuilt a map
from every calendar row. Lookup now uses binary search over normalized calendar
rows, avoiding full scans across repeated expiry resolution. The weekend case
now reads a second explicit contract expiry from the oracle. The focused suite
passed 14 tests. The first following full check stopped at two formatter
differences; after only those layout changes, `pnpm check` passed four files with
60 tests plus lint, strict TypeScript, and the production build.

The final high-reasoning review found no resolution defect. Its two P3 findings
strengthened the performance regression to bound numeric row reads across more
than 500 sorted calendar records and made the artifact list below directly
navigable. The first strengthened run used a 12-read ceiling and failed at 16
because one resolution performs separate expiry and target searches; the final
24-read ceiling remains logarithmic and distinguishes the implementation from a
linear scan. No further open-ended review was run.

A standalone Node oracle-validation probe did not run because Node does not
resolve the project's Vite-style directory imports, and a `vite-node` fallback
was unavailable. Neither attempt evaluated the oracle. A permanent fixture test
was added instead: it passes the oracle through the canonical validator and
requires zero diagnostics. The focused Issue #3 tests then passed two files and
15 tests; the final `pnpm check` passed 28 checked files, five test files with 61
tests, strict TypeScript, and the production build.

The local host used Node 25.2.1 instead of required Node 26.13.1, so its results
remain local feedback. Durable proof is provided by implementation commit
[`1b8dfa9`](https://github.com/vibhav005/backtest-trace/commit/1b8dfa953bf74242fdea0a5124ad9a19ba0b5388),
[PR #17](https://github.com/vibhav005/backtest-trace/pull/17), its successful
[pinned-runtime CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46394800776),
merge commit
[`52c897f`](https://github.com/vibhav005/backtest-trace/commit/52c897f51b2716dbaa717bbebe150bb4c3131326),
the closed [issue #3](https://github.com/vibhav005/backtest-trace/issues/3), and
the successful
[main-branch CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46395772350).

## Implemented artifacts

- [DTE resolver](../../../src/domain/calendar.ts) — typed requests, resolutions,
  and pure calendar logic;
- [DTE tests](../../../src/domain/calendar.test.ts) — synthetic behavioral,
  boundary, and lookup-complexity coverage;
- [calendar oracle](../../../src/fixtures/dte-calendar.ts) — hand-auditable
  open/closed sessions and contract expiries;
- [oracle contract test](../../../src/fixtures/dte-calendar.test.ts) — canonical
  validation and zero-diagnostic proof; and
- [options strategy contract](../../engine/options-strategy-contract.md) —
  executable resolution semantics.
