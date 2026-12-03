---
date: 2026-12-02
last_reviewed: 2026-12-03
stages: [Build, Test, Review, Document]
status: Merged and verified on pinned CI; extra bounded review verdict unavailable
---

# Equity EMA 20/50 Session

## Scope

[Issue #7](https://github.com/vibhav005/backtest-trace/issues/7) implements the
pure long-only EMA 20/50 replay. It adds no file adapter, worker, storage, UI,
short selling, extra indicator, same-close fill, adjusted execution price, or
live/broker connection.

## Implemented contract

- SMA-seed EMA20 and EMA50, retain deterministic fixed-point indicator state,
  and evaluate only strict crosses after both previous and current values exist.
- Decide from completed closes and resolve a pending order only at the exact
  next expected bar open derived from the supplied session calendar.
- Read a fill bar's timestamp and open before its close enters indicator state;
  never substitute a later bar for a missing expected open.
- Enter only from flat, close the whole long on a bearish cross, and record a
  bearish cross while flat without creating a short position.
- Deduct ₹20 entry brokerage before whole-share sizing, use exact `bigint` paise
  for fills and P&L, and reconcile completed pairs through the fill ledger.
- Retain unfilled entry/exit signals and any terminal open position explicitly.

## Red-green and verification

A deliberate public engine stub produced six focused failures with:

```text
pnpm exec vitest run src/domain/equity-ema.test.ts
```

The first implementation made all six pass. Six additional boundary tests cover
canonical fixture validity, a missing exit open, intraday timing, fill-before-
close access, invalid settings/data, and deterministic reversed input. The
first high-reasoning review then found two P1, five P2, and three P3 gaps.
Regressions now cover equivalent timestamp spellings, constant decimal EMA
equality, varying SMA seeds, collision-free opaque order IDs, unaffordable-open
evidence, null requests, canonical symbol identity, low-price fixture validity,
finite indicators, and observation of direct-fill timing. A second
high-reasoning review cleared those findings and found one P2 floating-point
rounding defect that could fabricate a bearish cross when the mathematical EMA
values were equal. A focused regression now proves equality after a nontrivial
post-seed recurrence, and deterministic fixed-point indicator state removes the
false exit. The corrected focused suite passes 19 tests.

After the fixed-point correction, a fresh local `pnpm check` passed Biome,
strict TypeScript, nine test files with 144 tests, and the production build.
Local Node 25.2.1 differed from required Node 26.13.1, so pinned CI remained the
authoritative release check.

An additional bounded read-only review was attempted after the correction. The
Windows Codex CLI inspected the requested files but detached before returning a
final verdict, including when retried through structured output. No clean-review
claim is made from those attempts; the two completed high-reasoning reviews and
their corrections remain the durable review evidence.

## Durable outcome

The implementation landed as
[`6d67f7e`](https://github.com/vibhav005/backtest-trace/commit/6d67f7e7cd72d18a7625ff3da53b433f0f4c95d7).
[PR #25](https://github.com/vibhav005/backtest-trace/pull/25) passed its
[pinned-runtime CI](https://github.com/vibhav005/backtest-trace/actions/runs/47041068273)
before merging as
[`1c841d0`](https://github.com/vibhav005/backtest-trace/commit/1c841d0cd8c7b329bb2355eaed9710ae41c1f29d),
which closed [Issue #7](https://github.com/vibhav005/backtest-trace/issues/7).
The merge commit's
[main-branch CI](https://github.com/vibhav005/backtest-trace/actions/runs/47076309840)
also passed the full gate on pinned Node 26.13.1.

## Artifacts

- [equity EMA engine](../../../src/domain/equity-ema.ts)
- [acceptance and boundary tests](../../../src/domain/equity-ema.test.ts)
- [synthetic golden oracle](../../../src/fixtures/equity-ema.ts)
- [frozen strategy contract](../../engine/equity-strategy-contract.md)
