---
date: 2026-11-30
last_reviewed: 2026-11-30
stages: [Build, Test, Review, Document]
status: Merged and verified implementation session
---

# Exact Money and Execution Session

## Scope

[Issue #4](https://github.com/vibhav005/backtest-trace/issues/4) adds pure,
dependency-free primitives for exact paise values, side-correct option fills,
adverse slippage, brokerage, atomic four-leg baskets, direct equity fills, and
cash/position ledger reconciliation. It adds no strategy selection, exit trigger,
indicator, UI, file, storage, worker, network, tax, or real-market-data behavior.

## Contract decisions

- Money, prices, fees, and cash use `bigint` paise; portable exact values serialize
  as base-10 integer strings.
- Option buys read ask, adjust upward, and round up to tick. Sells read bid,
  adjust downward and round down. If that adjusted value would round a valid,
  positive on-tick bid to zero tick units, clamp it to one tick and record it.
- Source bid and ask must already align to the historical contract tick.
- Every returned fill carries one configurable brokerage charge, defaulting to
  ₹20. A candidate valuation that returns no fill incurs no charge.
- An opening option basket contains four unique instruments, two buys and two
  sells, at one timestamp and quantity. A close must reverse each explicit held
  instrument, side, and quantity before any close fills are returned.
- Ledger reconciliation rejects duplicate orders or inconsistent cash and uses
  locale-independent position ordering.

## Red-green evidence

The focused command was:

```text
pnpm exec vitest run src/domain/execution.test.ts
```

All 14 initial tests failed against deliberate stubs. The narrow implementation
made all 14 pass. A later basket-shape test failed one of 16 tests because four
buy orders were accepted; requiring exactly two buys and two sells made all 16
pass. The first `pnpm check` stopped only on Biome import ordering and layout.
After those mechanical fixes, it passed six files and 77 tests plus lint, strict
TypeScript, and the production build.

An independent review used:

```text
codex review -c model=gpt-6.2-astra -c review_model=gpt-6.2-astra -c model_reasoning_effort=high --uncommitted
```

It found four P2 defects and one P3 evidence gap. Five of 17 focused tests then
failed, reproducing off-tick quote repair, exits not bound to held legs, negative
ledger quantities, locale-dependent ordering, and the unimplemented explicit
close seam. After narrow corrections, all 17 passed. A fresh `pnpm check` passed
31 Biome-checked files, strict TypeScript, six test files with 78 tests, and the
production build.

A corrected review at the same model and reasoning level found three P2 close
integrity gaps: an exit could predate entry, change the held contract tick, or
reuse an opening order ID and create an unreconcilable round trip. Three new
assertions first failed at the earliest unchecked timestamp boundary. The close
primitive now requires a strictly later instant, the same tick for each held
instrument, and disjoint opening/closing order IDs; the focused 17-test suite
then passed.

The third review found two P2 gaps and one P3 evidence gap. Offset-free times
could depend on the host timezone, and a caller could assemble individually
valid opening fills with different timestamps before closing them as one basket.
Two new tests failed before correction. Fill creation now requires a strict
`+05:30` timestamp with at most millisecond precision, and close validation
rechecks the entire held opening as an atomic synchronized basket. The focused
suite passed 18 tests, and the true final `pnpm check` passed 31 Biome-checked
files, strict TypeScript, six test files with 79 tests, and the production build.

The fourth review found two P2 constructor-integrity gaps. A forged held fill
could balance its cash while violating the original quote and tick, and two
canonical strings for the same instant could be treated as unsynchronized. Two
new tests failed before correction. Modeled option fills now retain their
adverse basis points and are recomputed before close, while basket timestamps
compare parsed instants. The focused suite passed 19 tests and a fresh full gate
passed six test files with 80 tests plus lint, strict TypeScript, and build.

The fifth review found three P2 gaps around non-default costs and ledger trust.
Closing could fall back to default costs, held legs could mix cost settings, and
a ledger fill could balance cash without being producible by its execution
model. Three tests failed before correction. Basket executions now retain one
effective cost configuration, close inherits and enforces it, and reconciliation
revalidates option and direct fills. The focused suite passed 20 tests; after one
TypeScript literal-narrowing correction, the full gate passed six test files
with 81 tests plus lint, strict TypeScript, and build.

The bounded sixth review found five P2 runtime and audit-integrity gaps plus two
P3 contract-documentation gaps. A new focused case and added ledger assertions
first left two of 21 tests failing. Runtime sides and opening phases now reject
invalid values; reconciliation requires retained direct prices, recorded option
slippage, and a known fill kind. The cost contract now distinguishes frozen
strategy defaults from configurable primitive verification and explains close
inheritance. The focused suite passed 21 tests, and `pnpm check` passed 31
Biome-checked files, strict TypeScript, six test files with 82 tests, and build.

The local host used Node 25.2.1 instead of required Node 26.13.1, so those local
results were provisional. The implementation landed in
[`1cc9cc3`](https://github.com/vibhav005/backtest-trace/commit/1cc9cc38e75525a741ccde53e9b8f5e478f98540).
[PR #19](https://github.com/vibhav005/backtest-trace/pull/19) passed its
[pinned-runtime CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46448630107)
before merging as
[`03e5b13`](https://github.com/vibhav005/backtest-trace/commit/03e5b13b7e121bd020745684441a642e5d2edb63).
The merge closed [Issue #4](https://github.com/vibhav005/backtest-trace/issues/4),
and its [main-branch CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46448805583)
passed the same pinned-runtime gate.

## Implemented artifacts

- [exact money](../../../src/domain/money.ts) — INR parsing and portable paise
  serialization;
- [execution and ledger](../../../src/domain/execution.ts) — fills, fees, atomic
  basket opening/closing, and reconciliation; and
- [execution tests and golden oracle](../../../src/domain/execution.test.ts) —
  rounding, validation, atomicity, brokerage, deterministic ordering, and the
  eight-fill -₹138 reconciliation.
