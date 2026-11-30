# NIFTY 50 iron condor

**Status** Frozen strategy rules. Calendar/DTE resolution and generic fill,
brokerage, atomic-basket, and ledger primitives are implemented; selection,
strategy exits, and receipts remain planned.

**Last reviewed** 2026-11-30

## Run settings

- Trade NSE NIFTY 50 index options. Run weekly and monthly expiry series independently and record the series on every receipt.
- Require explicit positive `profitTargetPercent` and `stopLossPercent` for every run. Both inputs start blank.
- Trade one lot using the lot size valid for the selected contracts on the entry session. Allow at most one open position per run.

## Entry session and contracts

Compute the 14-DTE entry and 4-DTE exit target dates by subtracting calendar days
from the actual expiry date in `Asia/Kolkata`. Resolve a target date classified
as an NSE closure to the next published open session strictly before expiry.
Record the target and resolved dates. An absent calendar date is unknown coverage,
not a closure. If no eligible fallback session exists, skip an unopened expiry or
mark an already-open position unresolved; never invent a session. A missing quote
on a confirmed open session is a quote-data gap.

The implemented resolver returns the expiry, requested DTE, target date,
resolved date, actual DTE, and whether a roll occurred. A confirmed closure is
scanned forward one supplied calendar date at a time. Encountering an unknown
date stops resolution with `unknown-coverage`; reaching expiry without an open
session returns `no-fallback`. Entry failures produce `skip`, while exit failures
produce `unresolved`. `rolled` is true only when a different open session was
selected, not merely attempted. A confirmed-closed expiry and a target outside
the representable `YYYY-MM-DD` range are rejected. The resolver does not infer
weekdays or query a network.

Search the entire resolved entry session from 09:45 IST until strictly before the
exchange close. Use the first complete synchronized snapshot with a valid basket.
From its observed NIFTY 50 level, choose the nearest listed ATM strike for that
expiry and series. Break a tie toward the lower strike. At an ATM of 24,000, the
contracts are:

| Side | Right | Strike offset | Example |
| --- | --- | --- | --- |
| Buy | Put | ATM − 500 | 23,500 PE |
| Sell | Put | ATM − 400 | 23,600 PE |
| Sell | Call | ATM + 400 | 24,400 CE |
| Buy | Call | ATM + 500 | 24,500 CE |

Require all four exact listed contracts, a common expiry and lot size, usable
quotes and a positive modeled initial credit. Continue chronologically past an
incomplete or invalid candidate. Hold the same four contract IDs through exit.
Execute the legs as one modeled basket at the snapshot and charge each leg order
separately. If no candidate qualifies before close, record why the expiry was
skipped.

## Exit

After entry, evaluate gross liquidation P&L at each complete eligible snapshot using the modeled prices for the reversal of the four leg orders. Apply the first exit that qualifies:

- Profit target when `grossPnl >= initialGrossCredit × profitTargetPercent / 100`.
- Stop loss when `grossPnl <= −initialGrossCredit × stopLossPercent / 100`.
- Time exit at the first complete snapshot at or after 15:15 IST and before the market closes on the resolved 4-DTE session.

At a snapshot that satisfies multiple conditions, record each triggered reason
and execute a single close. If still open at the end of the scheduled exit
session without a qualifying snapshot, record an unresolved exit and its coverage
reason. The position remains modeled as open, so end that cohort run and do not
enter later expiries. Mark its requested range as incomplete. Count unresolved
positions separately from realized results. See the [data contract](data-contract.md)
and [cost and rounding rules](costs-and-rounding.md).

The model assumes simultaneous execution at recorded quotes with the configured adjustment. An exchange order book records quantities and can change between orders. [NSE equity derivatives contract specifications](https://www.nseindia.com/products-services/equity-derivatives-contract-specifications), [NSE market timings](https://www.nseindia.com/market-data/market-timings), [OIC short iron condor](https://www.optionseducation.org/strategies/all-strategies/short-condor)
