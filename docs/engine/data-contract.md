# Market data contract

**Status** Proposed normalized records for the planned import and validation pipeline.

## Dataset and calendar

Each dataset carries a schema version, dataset ID, content digest, provenance, declared timestamp zone and covered date range. Provenance identifies synthetic, manually supplied or imported data and records its source and stated usage rights. The public demo uses synthetic data. User-supplied market data stays local. NSE describes how it licenses exchange data. [NSE data usage policy](https://www.nseindia.com/market-data/nse-data-policy)

Use explicit exchange-calendar records keyed by local date in `Asia/Kolkata`.
Every date in the declared coverage is classified as `open` or `closed`; an open
date supplies its session open and close instants, while a closed date supplies
a reason when known. A date absent from coverage is unknown, not a confirmed
closure, and must never be rolled silently. Keep the actual expiry date, series
designation, lot size and tick with the applicable historical contract metadata.
NSE issues effective-dated revisions to contract lot sizes. [NSE contract specifications](https://www.nseindia.com/products-services/equity-derivatives-contract-specifications), [NSE lot-size revision circular](https://nsearchives.nseindia.com/content/circulars/FAOP70616.pdf)

## Options

| Record | Required content |
| --- | --- |
| Contract | Stable contract ID, exchange, underlying, expiry date, weekly or monthly series, put or call, strike, historical lot size, tick and listing validity. |
| Snapshot | Stable snapshot ID, common observation timestamp and option quote rows for the observed contracts. An entry-eligible snapshot also carries NIFTY 50 spot from that observation. |
| Quote | Snapshot ID, contract ID, bid and ask in INR decimal strings. |

Each basket needs four options from the same observation. At entry, the same observation supplies the underlying price used for ATM selection; an exit revalues the four contract IDs already opened and does not require spot. Require a usable, positive price for each executable side, with bid at or below ask and prices consistent with the historical tick. Detect missing or conflicting quotes, missing metadata and observations outside a valid exchange session. Preserve gaps and coverage in the run report. Every observation used by a decision must be available by that event timestamp.

Some expired-options feeds provide candles, volume and open interest. Those inputs lack the bid and ask required for a four-leg snapshot. [Upstox expired historical candle fields](https://upstox.com/developer/api-documentation/get-expired-historical-candle-data/)

## Equities

Each bar supplies the exchange and symbol, interval, session date, open and close
timestamps, and raw, unadjusted open, high, low and close in INR decimal strings.
V1 rejects adjusted execution series because a back-adjusted open cannot represent
the cash price or share quantity filled on that date. Corporate-action adjustment
is outside v1 and the report must warn that an affected raw series can distort an
EMA comparison. Volume is optional and must be non-negative when supplied.
Validate chronological, non-overlapping bars, expected session coverage and
consistent OHLC bounds.

Sort validated events chronologically and retain source references for audit. Show the requested period, data covered and why candidates were skipped or left unresolved. For pricing details, see [costs and rounding](costs-and-rounding.md).
