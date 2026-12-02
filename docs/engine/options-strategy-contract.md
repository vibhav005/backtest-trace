# NIFTY 50 iron condor

**Status** Frozen strategy rules. Calendar/DTE resolution, entry selection,
strategy exits, audit receipts, and generic execution primitives are implemented.

**Last reviewed** 2026-12-01

## Run settings

- Trade NSE NIFTY 50 index options. Run weekly and monthly expiry series independently and record the series on every receipt.
- Require explicit positive `profitTargetPercent` and `stopLossPercent` for every
  run. Both inputs start blank. The entry boundary accepts ordinary unsigned
  decimal strings with at least one non-zero digit; signs, exponent notation,
  blank values, and zero are invalid.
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

The implemented entry selector requires the calendar module's resolved 14-DTE
entry result rather than a caller-supplied bare date. It filters contracts by
NSE, NIFTY 50, expiry, series, and listing validity; sorts eligible snapshots by
their exact instant; and records a stable reason for every rejected candidate.
An existing held basket blocks another entry. Missing spot, strikes, exact legs,
quotes, common lot size, or positive modeled gross credit are never repaired or
substituted. Leg-specific failures retain the role, contract ID when known,
right, and expected strike for audit.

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

The implemented exit selector verifies the supplied 4-DTE resolution against the
same immutable dataset. Target and stop exits remain eligible on known sessions
before an unavailable scheduled boundary; a future calendar gap cannot erase an
earlier decision. It reverses the exact held contract IDs atomically, compares
unrounded rational thresholds to gross P&L, records tied reasons once, and emits
an eight-fill receipt. Unresolved receipts retain the opening decision, series,
calendar outcome, quote-gap evidence, and cohort-halt state.

The model assumes simultaneous execution at recorded quotes with the configured adjustment. An exchange order book records quantities and can change between orders. [NSE equity derivatives contract specifications](https://www.nseindia.com/products-services/equity-derivatives-contract-specifications), [NSE market timings](https://www.nseindia.com/market-data/market-timings), [OIC short iron condor](https://www.optionseducation.org/strategies/all-strategies/short-condor)
