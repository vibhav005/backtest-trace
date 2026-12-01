# ADR 0002 · Synchronized Option Quotes

**Status** Accepted design decision. Entry selection implemented; exit
integration planned.

## Context

An iron condor has four option contracts with separate prices. Historical option candle fields describe trades over intervals. The replay needs executable-side quotes for all four contracts at one decision timestamp. [OIC short iron condor](https://www.optionseducation.org/strategies/all-strategies/short-condor) · [Upstox expired option candle fields](https://upstox.com/developer/api-documentation/get-expired-historical-candle-data/)

## Decision

Require a common snapshot timestamp and valid bid and ask quotes for the required contracts. An entry-eligible snapshot also requires a contemporaneous underlying spot because entry selects ATM and the four contracts. After entry, an exit snapshot needs usable reversal prices for those same four contract IDs; it does not require spot to select them again. The options engine treats a qualifying snapshot as an atomic modeled basket with explicit adverse slippage. A middle-of-spread mark can be shown separately if useful. Entry and exit decisions use the executable-side model in the [options strategy](../../engine/options-strategy-contract.md).

## Consequences

- The run reports missing or invalid legs and marks a missed exit unresolved.
- Underlying bars and per-contract option candles may provide context. Fill simulation requires eligible synchronized quotes.
- The public demo uses a synthetic chain. Historical research requires permitted data with suitable snapshot coverage. [NSE historical data](https://www.nseindia.com/market-data/eod-historical-data-subscription)
