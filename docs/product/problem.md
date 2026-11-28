# Problem

**Status** · V1 problem statement

**Last reviewed** · 2026-11-28

The primary user is the builder’s father. He wants to evaluate a repeatable NIFTY Iron Condor and check what the backtest did with his rules. A useful result must let him trace an expiry from the ATM reference and strike selection through four entry fills, four exit fills, brokerage, and realized P&L.

A P&L total alone leaves important questions open. The proposed desk makes it possible to check why a run entered at a particular time, whether the same contracts were closed, and how an unavailable quote affected a result. Weekly and monthly expiries are examined as separate cohorts. Equity EMA 20/50 crossovers serve a second workflow with simpler execution and its own data input.

## Validation goals

- The primary user can run the synthetic Iron Condor demo and find the cost and price of every leg.
- Given one completed example, he can reproduce net P&L using the trade receipt and a calculator.
- Given a skipped or unresolved expiry, he can identify the missing input or rule that determined the outcome.
- He can switch between the options and equity workflows and identify which data and assumptions each result used.

Observe the first session before making claims about ease of use. Record only anonymized findings and synthetic examples in the public evidence pack.

See the [v1 requirements](prd.md) and [experience principles](../design/experience-principles.md).
