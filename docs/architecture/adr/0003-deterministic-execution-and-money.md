# ADR 0003 · Deterministic Execution and Money

**Status** Accepted. Exact execution, ledger primitives, Iron Condor receipts,
and equity EMA replay are implemented. Versioned local receipts and export are
implemented; cohort orchestration remains planned.

## Context

Users need to trace a result from source data to position, fill, cash movement, and exit. Input ordering, timestamps, fee treatment, and rounding can otherwise change the result across runs.

## Decision

Process explicit canonical events in timestamp order. Persist the strategy version and effective run settings, including the scheduled timing rules and threshold units. Keep a replay event ledger with sources, reasons, and fill inputs.

Represent executable INR prices and cash values as integer paisa. Parse input decimals directly and apply the configured contract tick separately from display formatting. Use exact integer arithmetic for cash and rational integer comparisons for percentage triggers. Serialize exact integer values as decimal strings in JSON exports. [ECMAScript BigInt specification](https://tc39.es/ecma262/multipage/ecmascript-data-types-and-values.html#sec-ecmascript-language-types-bigint-type)

## Consequences

- Identical canonical inputs, run settings, and engine version produce identical ledger events in the same order.
- Options target and stop rules inspect gross P&L relative to opening gross credit. Net results separately deduct brokerage.
- Equity indicators are separate from money. Signals use completed bars and fill at the next bar open. [Next-bar execution convention](https://www.tradingview.com/pine-script-docs/faq/strategies/)
- Test fixtures should cover event ordering, same-timestamp priorities, quote validation, both rounding directions, and cumulative cash accounting. [Costs and rounding](../../engine/costs-and-rounding.md)
