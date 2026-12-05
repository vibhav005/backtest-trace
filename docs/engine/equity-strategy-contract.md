# Equity EMA crossover

**Status** Frozen strategy rules. The engine, synthetic golden oracle, canonical
JSON import, worker execution, investigation UI, history, and audit export are implemented.

**Last reviewed** 2026-12-04

Run this long-only strategy independently of the NIFTY 50 options strategy. Accept 5-minute, 15-minute, hourly or daily bars when the supplied dataset validates for that timeframe. Each run requires a positive fixed rupee allocation.

## Indicator

Use the completed bars' closes in chronological order. Seed each EMA with the arithmetic mean of its first `N` closes on the `N`th bar. Subsequent closes use the recurrence below.

```text
alpha(N) = 2 / (N + 1)
EMA(N, N) = (C(1) + ... + C(N)) / N
EMA(N, t) = alpha(N) × C(t) + (1 − alpha(N)) × EMA(N, t − 1)
```

Use `N=20` for the fast EMA and `N=50` for the slow EMA. Wait until both the current and previous bars have both values before evaluating a crossing. The engine carries EMA state in deterministic fixed-point arithmetic at `10^-24` paise computation precision. Strict cross comparisons use values rounded to `10^-18` paise, so differences below half that decision unit are equal. Convert to floating-point rupees only for receipt display; display conversion never drives a signal.

## Signals and fills

- Enter from flat when previous EMA20 is at or below EMA50 and current EMA20 is strictly above EMA50.
- Close the entire long position when previous EMA20 is at or above EMA50 and current EMA20 is strictly below EMA50.
- Generate the signal after the crossing bar closes. Fill at the next expected
  bar's open using its observed opening price. At that event, inspect only the
  timestamp and open; later high, low and close values cannot influence the fill.
  If the expected bar or its opening observation is missing, record the signal as
  unfilled. Structurally invalid bars are rejected by import validation before
  replay.
- Treat the fixed rupee allocation as the maximum entry cash outflow, including
  ₹20 entry brokerage. Buy the largest whole share count for which
  `shares × open price + ₹20 <= allocation`; skip when even one share plus the
  entry charge does not fit.
- Charge ₹20 brokerage for each filled entry or exit order. A completed round trip therefore carries ₹40 modeled brokerage.
- Keep any position still open at the end of the dataset identified as open. Record any signal without an observed next-bar open separately from realized trades.

The receipt records symbol, interval, allocation, indicator values, the signal bar close, the fill bar open, brokerage and net P&L. See the [data contract](data-contract.md) and [cost and rounding rules](costs-and-rounding.md). [TradingView strategy execution and next-bar fills](https://www.tradingview.com/pine-script-docs/faq/strategies/)

The implemented [pure engine](../../src/domain/equity-ema.ts) processes one
validated symbol/interval stream without React, storage, files, or network
access. Its [synthetic oracle](../../src/fixtures/equity-ema.ts) proves the
documented EMA values, exact next-open timing, whole-share sizing, long-only
state, unfilled outcomes, and the -₹240 round trip.
