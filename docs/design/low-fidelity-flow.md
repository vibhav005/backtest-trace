# Low Fidelity User Flow

**Status** · Draft awaiting intended-trader validation

**Last reviewed** · 2026-11-28

Backtest Trace opens as an investigation desk, not a marketing dashboard. The
user should be able to answer three questions without leaving the page: what was
tested, whether the data was sufficient, and why each modeled trade occurred.
The flow preserves the rules in the [v1 requirements](../product/prd.md) and
[engine contracts](../engine/options-strategy-contract.md).

## Critical journey

```text
Open desk
  -> choose synthetic demo or local file
  -> choose Iron Condor or EMA 20/50
  -> enter required assumptions
  -> inspect data coverage and blocking errors
  -> run replay
  -> inspect cohort or equity results
  -> open one receipt and reconcile the ledger
  -> export the versioned audit bundle
```

The **Run backtest** action stays disabled until required values are positive and
the dataset passes structural validation. Import never implies that the data is
complete enough for a particular run.

## Investigation desk

```text
+ Backtest Trace ------------------------------------------- [Export]
| DATA                    | PLAYBOOK             | RUN SETTINGS
| [Synthetic demo]        | (o) NIFTY Condor     | Date range
| [Import local file]     | ( ) EMA 20/50        | Target %  [   ]
| Coverage: 2021—2022     | Weekly + Monthly     | Stop %    [   ]
| [Inspect data quality]  | Rules [View]         | [Run backtest]
+-----------------------------------------------------------
| Results will remain here while a receipt opens beside them.
+-----------------------------------------------------------
```

The upper band behaves like a lab bench: dataset, playbook, and assumptions stay
visible together. There is no detached hero section or generic grid of vanity
metrics. Field errors sit beside the value that must change.

For the equity playbook, the settings column replaces target and stop with
symbol, interval, date range, and positive rupee allocation. Chart interval and
execution interval remain separately labelled.

## Data quality checkpoint

```text
+ DATA QUALITY ---------------------------------------------+
| Dataset: Synthetic NIFTY snapshot set   Schema: v1
| Requested: 01 Jan—31 Mar                Covered: 03 Jan—31 Mar
| Calendar     PASS  60 open / 28 closed dates
| Contracts    PASS  weekly 13 / monthly 3 expiries
| Quotes       WARN  2 incomplete entry candidates
| Blocking     NONE
| [Back to setup]                              [Use dataset]
+-----------------------------------------------------------+
```

Show provenance, timezone, date coverage, expiry-series coverage, and separate
counts for structural errors and strategy-relevant gaps. An unknown calendar
date must never look like a confirmed closure. Adjusted equity OHLC is blocking;
missing option quotes remain visible as coverage evidence.

## Running and result states

While replay runs in the worker, keep the frozen run settings visible and show
the current phase—validating, normalizing, replaying, or summarizing. Cancel may
stop the worker but must not produce a partial result labelled complete.

```text
+ RUN: NIFTY IRON CONDOR -----------------------------------+
| Dataset / range / engine version / costs / target / stop
| Coverage: 16 candidates | 11 complete | 4 skipped | 1 unresolved
| [Weekly cohort] [Monthly cohort]              Status: INCOMPLETE
| Expiry      Entry       Exit        Reason       Net P&L
| 10 Feb      27 Jan      06 Feb      TARGET       ₹ ...   [Open]
| 17 Feb      —           —           MISSING LEG  —       [Open]
| 24 Feb      10 Feb      —           UNRESOLVED   —       [Open]
+-----------------------------------------------------------+
```

Weekly and monthly results never share aggregate totals. The equity playbook
uses its own table for filled round trips, unfilled signals, and positions still
open at the dataset boundary. Empty, no-trade, validation-error, cancelled, and
failed states each name the reason and the next useful action.

## Receipt and audit trail

```text
+ RECEIPT: EXPIRY 10 FEB -----------------------------------+
| ATM 24,000 | Entry target 14 DTE -> actual 13 DTE
| Exit reasons: TARGET + SCHEDULED | Initial credit ₹ ...
| Leg             Entry quote/fill      Exit quote/fill     Fee
| Long 23,500 PE  ask ... -> ...        bid ... -> ...      ₹40
| Short 23,600 PE bid ... -> ...        ask ... -> ...      ₹40
| Short 24,400 CE bid ... -> ...        ask ... -> ...      ₹40
| Long 24,500 CE  ask ... -> ...        bid ... -> ...      ₹40
| Gross P&L ₹ ...   Brokerage ₹160   Net P&L ₹ ...
| [Source snapshots] [Copy receipt] [Export audit bundle]
+-----------------------------------------------------------+
```

The receipt keeps the result table visible on wide screens and stacks beneath it
on narrow screens. Each leg shows contract ID, side, timestamp, source bid or
ask, adverse adjustment, tick rounding, quantity, and brokerage. Skipped and
unresolved receipts replace invented prices with the missing observation and
coverage reason. An equity receipt shows both EMA pairs, signal close, expected
next open, filled or unfilled status, whole-share sizing, and costs.

Export includes the dataset identity and provenance, run settings, strategy and
engine versions, coverage report, events, receipts, and exact-value JSON. It does
not export an imported private market-data file by default.

## Intended trader validation checklist

The intended trader should complete this with the synthetic demo before the Plan
gate is marked passed:

- Identify where to choose options versus equities without assistance.
- Explain which values must be entered before an options run can start.
- Find the data-coverage warning before interpreting P&L.
- Distinguish weekly, monthly, skipped, and unresolved option outcomes.
- Open one receipt and recalculate gross P&L, ₹160 brokerage, and net P&L.
- Explain why an unresolved trade has no invented closing price.
- Find an unfilled equity signal and state why no trade was booked.
- Export the audit bundle and identify the assumptions attached to it.
- Name any label, step, or number that remains confusing.

Record only the validation date, anonymized observations, resulting decisions,
and approved changes in the public evidence pack. See the
[experience principles](experience-principles.md) and
[data contract](../engine/data-contract.md).
