# Market data contract

**Status** Canonical schema v1, validation, local JSON import, coverage reports,
and both replay integrations implemented; CSV adapters remain planned.

**Last reviewed** 2026-12-03

## Canonical schema v1

The [domain model](../../src/domain/market-data.ts) defines one versioned
`CanonicalDataset`. The root carries schema version `1`, dataset ID, an opaque
non-blank content digest, `Asia/Kolkata`, inclusive calendar coverage, and
provenance. Separate arrays hold exchange-calendar days, option contracts,
synchronized snapshot metadata, option quotes, and equity bars. Every
source-derived record carries a non-blank opaque `sourceRef` that normalization
preserves unchanged.

The [validator](../../src/import/validate-dataset.ts) accepts `unknown` and
returns either a normalized dataset or deterministic issues with stable `code`,
`path`, `message`, and optional `sourceRef`. Successful and failed results can
also carry deterministic nonfatal diagnostics for usable data gaps. It never
mutates its input. Valid shuffled arrays are sorted by canonical keys; duplicate
keys fail instead of being silently overwritten.

V1 INR strings use ordinary decimal notation with at most two fractional digits.
Validation parses them transiently as integer paise for exact comparisons and
tick checks, while output retains the original accepted strings. Scientific
notation, signs, commas, leading-zero variants, and sub-paisa values are invalid.
Volume is an optional non-negative whole-number string. NSE instants use strict
RFC 3339 timestamps with `+05:30` and at most three fractional-second digits;
structural validation accepts observations at the supplied session boundaries,
while later strategy rules decide stricter entry and exit cutoffs.

The digest remains opaque in this slice because the canonical hashing algorithm
and self-field exclusions are not yet frozen. Recomputing it would make an
undocumented identity claim.

## Local import and coverage

The [local adapter](../../src/import/local-import.ts) accepts the explicit format
identifier `backtest-trace/canonical-json@1`. It parses text without reading a
path or making a network request, delegates all structural rules to the canonical
validator, and returns stable parse, format, or validation failures. Successful
imports include the normalized dataset and a deterministic report covering the
declared date range, provenance kind, calendar sessions, option records, equity
bars, distinct equity streams, and nonfatal diagnostics.

The [worker protocol](../../src/worker/protocol.ts) revalidates datasets before
simulation and emits the coverage report before its replay message. The
[synthetic demo registry](../../src/fixtures/demo.ts) creates a fresh,
project-owned Iron Condor lifecycle or equity EMA dataset for each run. Imported
text, validation details, and normalized datasets remain inside browser worker
messages; no upload or broker connection exists.

### Example validation issues

| Code | Example |
| --- | --- |
| `REQUIRED` / `INVALID_PROVENANCE` | Missing dataset ID, source description, or stated usage rights. |
| `CALENDAR_COVERAGE_GAP` | A date inside declared coverage has no open/closed classification. |
| `INVALID_CALENDAR_SESSION` | An open session does not increase, or a closure carries session timestamps. |
| `EXPIRY_ON_CLOSED_SESSION` | An option expiry is classified as a confirmed exchange closure. |
| `DUPLICATE_CONTRACT_ID` / `DUPLICATE_QUOTE_KEY` | Stable entity or snapshot-contract key repeats. |
| `UNKNOWN_SESSION_DATE` | A quote snapshot or bar refers to a date absent from calendar coverage. |
| `OBSERVATION_ON_CLOSED_SESSION` | A record appears on an explicitly closed date. |
| `BID_ABOVE_ASK` / `OFF_TICK_QUOTE` | Executable quote sides conflict or do not align to the historical tick. |
| `INVALID_OHLC_BOUNDS` / `OVERLAPPING_EQUITY_BAR` | A raw bar violates price bounds or overlaps its own symbol/interval stream. |
| `MISSING_EQUITY_BAR` | A nonfatal diagnostic identifies a gap between otherwise valid adjacent bars. |

## Dataset and calendar

Each dataset carries a schema version, dataset ID, content digest, provenance, declared timestamp zone and covered date range. Provenance identifies synthetic, manually supplied or imported data and records its source and stated usage rights. The public demo uses synthetic data. User-supplied market data stays local. NSE describes how it licenses exchange data. [NSE data usage policy](https://www.nseindia.com/market-data/nse-data-policy)

Use explicit exchange-calendar records keyed by local date in `Asia/Kolkata`.
Every date in the declared coverage is classified as `open` or `closed`; an open
date supplies its session open and close instants, while a closed date supplies
a reason when known. A date absent from coverage is unknown, not a confirmed
closure, and must never be rolled silently. Keep the actual expiry date, series
designation, lot size and tick with the applicable historical contract metadata.
An option expiry classified by the supplied calendar as a confirmed closure is
invalid. An expiry outside supplied calendar coverage remains unknown rather
than being treated as closed.
NSE issues effective-dated revisions to contract lot sizes. [NSE contract specifications](https://www.nseindia.com/products-services/equity-derivatives-contract-specifications), [NSE lot-size revision circular](https://nsearchives.nseindia.com/content/circulars/FAOP70616.pdf)

## Options

| Record | Required content |
| --- | --- |
| Contract | Stable contract ID, exchange, underlying, expiry date, weekly or monthly series, put or call, strike, historical lot size, tick and listing validity. |
| Snapshot | Stable snapshot ID, common observation timestamp and option quote rows for the observed contracts. An entry-eligible snapshot also carries NIFTY 50 spot from that observation. |
| Quote | Snapshot ID, contract ID, bid and ask in INR decimal strings. |

Each basket needs four options from the same observation. At entry, the same observation supplies the underlying price used for ATM selection; an exit revalues the four contract IDs already opened and does not require spot. Require a usable, positive price for each executable side, with bid at or below ask and prices consistent with the historical tick. Detect missing or conflicting quotes, missing metadata and observations outside a valid exchange session. Preserve gaps and coverage in the run report. Every observation used by a decision must be available by that event timestamp.

The implemented entry selector consumes a validated canonical dataset. It uses
the supplied open-session boundary, contemporaneous spot, exact contract
identities, and bid/ask rows without inventing missing data. Candidate rejection
is an auditable strategy outcome; it does not mutate or re-normalize the dataset.
The selector treats the validated dataset as immutable and memoizes its
collision-free quote index by dataset identity for repeated expiry searches.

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

Intraday bars are anchored to the supplied session open. A `5m`, `15m`, or `1h`
bar normally closes one interval later; the last bar may be shortened only to
end exactly at the supplied session close. A `1d` bar spans the complete supplied
session. Within one session, the next expected opening is the prior bar close;
across sessions, it is the next supplied open-session start, skipping confirmed
closures. A later opening produces a `MISSING_EQUITY_BAR` diagnostic without
rejecting the dataset, so replay can expose missing next-open data instead of
silently filling at a later bar.

Sort validated events chronologically and retain source references for audit. Show the requested period, data covered and why candidates were skipped or left unresolved. For pricing details, see [costs and rounding](costs-and-rounding.md).

The implemented [equity engine](../../src/domain/equity-ema.ts) consumes one
validated canonical symbol/interval stream. It sorts bars deterministically,
derives the exact next expected open from bar/session boundaries, refuses to
substitute a later observation, and reads a fill bar's open before its close is
allowed into indicator state.
