---
status: Draft
last_reviewed: 2026-11-28
---

# Test Strategy

This document defines the intended quality gates for the NIFTY Iron Condor
14-to-4 DTE workflow and EMA20/50 signal logic. The application scaffold exists,
but strategy implementation has not started. All committed fixtures must be
deterministic and synthetic. Tests and examples must never contain broker
credentials or redistributed exchange data.

## Test layers

1. **Pure unit tests** cover normalization, EMA calculations, expiry and contract
   selection, four-leg valuation, fees, and P&L reconciliation.
2. **Golden scenario tests** run a complete strategy through a small,
   hand-calculated dataset.
3. **Property tests** generate valid inputs and check invariants rather than one
   expected number.
4. **Browser tests** exercise the critical user journey with synthetic data.
5. **Manual accessibility checks** complement automated checks; an automated
   score alone is not proof of accessibility.

## Golden fixtures

Keep fixtures small enough to audit by hand.

### EMA crossover

`ema-cross-up` contains 50 completed daily closes of 100 followed by 110.
With SMA initialization and `alpha = 2 / (period + 1)`, the expected values after
the last bar are:

- EMA20: `100.95238095`
- EMA50: `100.39215686`
- one strict bullish crossover on the final close;
- no signal before 50 completed closes; and
- no execution using that same closing price.

`ema-cross-down-from-flat` mirrors the last close at 90. It emits the bearish
cross but opens no short position. A separate `ema-round-trip` fixture first
enters long on a bullish cross, fills on the next open, then crosses down and
fills the exit on the following open.

For `ema-round-trip`, use 50 closes at 100, bar 51 close 110, bar 52 open 100
and close 110, bar 53 close 80, then bar 54 open 80. At bar 53, EMA20 is
`99.73652953` and EMA50 is `99.95446698`, so the long exits at bar 54. A ₹1,020
allocation buys 10 shares after the ₹20 entry charge. The ₹200 gross loss plus
two ₹20 charges produces -₹240 net P&L.

### Four-leg ledger reconciliation

Use a synthetic ATM of 24,000, one expiry, strikes
`23,500P/23,600P/24,400C/24,500C`, and a synthetic historical lot size of 10.
The table contains modeled fill prices after adverse adjustment and outward
rounding, not raw source quotes.

| Leg | Entry | Exit |
| --- | ---: | ---: |
| Buy 23,500P | 1.00 | 0.20 |
| Sell 23,600P | 2.50 | 0.50 |
| Sell 24,400C | 3.00 | 0.80 |
| Buy 24,500C | 1.50 | 0.30 |

The oracle is a 3.00-point entry credit, 0.80-point exit debit, and ₹22 gross
realized P&L. There must be exactly eight fills and zero remaining positions.
Eight ₹20 brokerage charges produce -₹138 net P&L. This deliberately small
fixture makes a missing or miscounted fee obvious.

### Lifecycle and failure fixtures

- `session-calendar` supplies explicit E-14, E-4, expiry, weekend, and holiday
  records. Tests must use supplied expiry metadata, not infer a weekday. Separate
  cases cover an unknown calendar date and a closure with no open fallback before
  expiry; neither may invent a session.
- `condor-gap` supplies two time-ordered, synchronized bid/ask snapshots for
  the four held contracts after entry. The first snapshot reaches the gross
  stop-loss threshold, and the second would reach the gross profit target if
  the position were still open. The first snapshot closes all four legs and
  records the stop-loss reason.
- `missing-entry-leg` omits one required quote, then supplies a later complete
  snapshot. The engine ignores the incomplete candidate and opens exactly four
  legs at the later time. `missing-exit-leg` has no later complete scheduled-exit
  snapshot, so it leaves one unresolved four-leg position and ends the cohort.
- `minimum-tick-bid` supplies a valid one-tick sell bid. The modeled sale stays
  at one tick and records that adverse slippage was clamped.
- `equity-import-boundaries` rejects adjusted OHLC and proves that missing
  next-open data produces an unfilled signal rather than a fabricated price.
- `malformed-data` covers duplicate quote keys within a snapshot, duplicate bar
  keys, invalid OHLC, negative prices, unordered strikes, timezone mistakes, and
  zero lot size. Multiple contracts may legitimately share one snapshot time.

## Property invariants

- Identical dataset, configuration, and engine version produce identical output.
- Shuffled valid rows normalize to the same result. Duplicate entity keys fail;
  quote rows for different contracts may share a synchronized timestamp.
- Given fixed fill events with the same timestamps, contracts, sides,
  quantities, and base quotes, increasing fees or adverse slippage cannot
  improve net P&L.
- With zero fixed costs, doubling lots doubles all cash flows and P&L.
- All four legs share underlying, expiry, quantity, and open/close lifecycle.
- Signal generation never reads after its decision timestamp. A next-open equity
  fill reads only the timestamp and opening price available at that open.
- Closing a position leaves no quantity and ledger cash flows equal reported P&L.

## Browser and accessibility coverage

The critical browser test imports a synthetic dataset, configures a strategy,
runs it, inspects assumptions and the trade ledger, and exports a reproducible
report. Add tests for empty, loading, validation-error, no-trade, and failed-run
states. Verify keyboard-only operation, visible focus, semantic names, error
announcements, logical headings, zoom and narrow viewports, reduced motion,
non-color status cues, and a table alternative for every material chart.

## Release gate

The future CI command set must run unit, golden, property, browser, accessibility,
type, build, and documentation-link checks. The current scaffold commands are in
the repository guide; add exact commands there as later test layers arrive. A
release needs fresh passing output, the golden ledger reviewed by a human, and
no real market data in tracked files.

## Specification status

The PRD and engine contracts freeze the v1 strategy semantics needed to turn
these cases into executable tests. If implementation exposes a genuine
ambiguity, resolve it in the PRD, a strategy contract, or an ADR before encoding
an assumption only in a test.

[Evidence pack](../evidence/index.md) · [30-day roadmap](../release/roadmap.md)
