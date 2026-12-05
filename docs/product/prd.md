# V1 Product Requirements

**Status** · Approved v1 baseline

**Last reviewed** · 2026-12-05

**Approval** · Intended-trader and sponsor approval reported on 2026-11-28

## Outcome

Let the primary user run his NIFTY Iron Condor rules on a compatible dataset and reconcile the result from the original quotes through fees. Deliver a separate equities workflow for EMA 20/50. See the [problem and validation plan](problem.md).

## NIFTY Iron Condor

| Area | Requirement |
|---|---|
| Contract cohorts | Use historical NSE expiry and lot-size data. Run weekly and monthly as independent cohorts. Within a cohort, hold at most one position at a time with one lot per leg. |
| Calendar | Count days to expiry in calendar days from the NSE session date. If the 14-DTE or 4-DTE target date is a confirmed NSE closure, use the next NSE session strictly before expiry. Record both the target date and actual session. Missing calendar coverage is an error, not a closure. With no eligible fallback, skip an unopened expiry or mark an opened position unresolved. |
| Entry | On the resolved 14-DTE session, use the first valid complete synchronized entry snapshot at or after 09:45 IST and strictly before market close. A valid entry snapshot has the contemporaneous underlying price, all four exact executable-side quotes, and a positive modeled opening credit. Continue chronologically past incomplete or invalid candidates; if none qualifies before market close, skip the expiry and record why. |
| Contracts | Select ATM as the nearest listed strike to the observed underlying price, choosing the lower strike on a tie. Sell the PE at ATM − 400 and the CE at ATM + 400. Buy the PE 100 points below the short put and the CE 100 points above the short call. Use the same expiry and the same four contract IDs through exit. |
| Fill assumptions | Use ask for buys and bid for sells. Apply an additional 0.5% adverse adjustment and round outward to a valid positive tick. Label a sell adjustment clamped at the one-tick minimum. Model ₹20 brokerage per filled leg order, or ₹160 for eight fills on a completed trade. |
| Inputs | Require explicit positive `profitTargetPercent` and `stopLossPercent` on every run. Both inputs start blank; zero and negative values are invalid. |
| Exit | Close at the earliest qualifying profit target, stop loss, or first complete snapshot at or after 15:15 IST and strictly before market close on the resolved 4-DTE session. Compare gross P&L before brokerage to the initial gross credit for both percentage triggers. A single close records every condition triggered at that snapshot. If the required close cannot be modeled, mark the position unresolved and stop that cohort run because overlap is forbidden. |

## Equity EMA 20/50

- Evaluate both EMAs on completed equity closes using the documented SMA-seeded calculation. An upward cross opens a long and a downward cross closes it to flat.
- Fill an order at the next expected bar's open using only information available
  at that open. Record an unfilled signal when the expected open is absent.
  Require an explicit positive fixed rupee allocation and size whole shares so
  the entry price plus ₹20 brokerage stays within it.
- Model ₹20 brokerage for each filled equity entry or exit order. Label that v1 excludes taxes and other statutory or exchange charges.
- Show the previous and current EMA values, signal bar, and modeled fill with the result. A documented Kite comparison can check parity when compatible data is available.

## Data and delivery

Provide an original synthetic demo and local import for compatible user files. Keep imported market files on the user's device. Support 5m, 15m, 1h, and daily views where the imported data provides the required observations. V1 execution accepts raw, unadjusted equity OHLC and warns that corporate actions are not adjusted. Display chart resolution and execution timing separately.

Use the historical session calendar to decide when to roll a target date. For a session recorded as open, missing quote data leads to a skipped entry or an unresolved exit.

## Acceptance criteria

- At an ATM of 24,000, the receipt shows long 23,500 PE, short 23,600 PE, short 24,400 CE, and long 24,500 CE on one expiry. A tie in nearest strikes selects the lower strike.
- A fixture with incomplete quotes at 09:45 and a complete snapshot later that session enters on the later snapshot. A closure fixture uses the next NSE session and displays both dates.
- A hand-calculated trade matches its gross P&L, eight ₹20 charges, and net P&L. Fixtures verify each exit reason and show missing required exit data as unresolved.
- A missing profit target or stop loss blocks the run. Weekly and monthly reports reconcile to their own completed, skipped, and unresolved expiry counts. A cohort with an open position cannot enter a second one.
- Zero or negative target, stop, or equity-allocation inputs are rejected. A one-tick option bid never produces a zero-price fill.
- A hand-calculated SMA-seeded EMA fixture identifies the correct completed-bar crosses, unfilled missing opens, whole-share sizing, and next-open fills. Changing the chart view preserves the execution settings.
- The primary user can open the synthetic demo and explain one trade using the receipt.

## Non-goals

Live order placement, broker account integration, hosted market-data collection, automated corporate action handling, portfolio margin, assignment simulation, parameter optimization, and other option strategies.

## Approved v1 scope deferral

The implemented investigation desk runs one selected expiry and series per
receipt. It keeps weekly and monthly settings separate but does not batch all
expiries or reconcile cohort-level counts and P&L. On 2026-12-05, the sponsor
explicitly approved deferring that acceptance criterion from v1. The engine's
single-expiry receipts remain in scope; cohort orchestration remains future work.

See the [glossary](glossary.md) and [experience principles](../design/experience-principles.md).
