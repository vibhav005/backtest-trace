# Glossary

**Status** · V1 terminology

**Last reviewed** · 2026-12-04

| Term | Meaning in Backtest Trace |
|---|---|
| NSE session date | The date of a historical NSE trading session in IST. The recorded calendar explicitly distinguishes an open session, a confirmed closure, and unknown coverage. Only a confirmed closure can roll. |
| Days to expiry (DTE) | Calendar days between the session date and the contract's expiry date. A run records the requested DTE and the DTE on the session it actually uses. |
| Weekly and monthly | Independent historically classified expiry series. V1 keeps separate run drafts and receipts; it does not aggregate a multi-expiry portfolio report. |
| ATM | The listed strike nearest to the observed underlying price. Choose the lower strike on a tie. |
| PE and CE | Put and call contracts, respectively. Strike, right, and expiry identify each leg in the receipt. |
| Iron Condor | One expiry with short PE and CE strikes 400 points below and above ATM, and long wings a further 100 points outward. |
| Historical lot | The contract quantity for one lot in the historical period under test. Use that quantity in each leg's cash flow. |
| Complete synchronized snapshot | One observation time with the underlying price needed for entry and the applicable bid or ask for every required contract. |
| Outward rounding | Round an adjusted buy price up and an adjusted sell price down to the contract tick. A sell already at the one-tick minimum stays positive and records that the adverse adjustment was clamped. |
| Initial gross credit | Net cash received when all four entry legs fill on the modeled prices, before brokerage. It is the denominator for the early-exit percentages. |
| Gross and net P&L | Gross P&L combines modeled entry and exit cash flows before brokerage. Net P&L deducts the modeled per-order brokerage. |
| Profit target and stop loss | Required positive run inputs. Profit target compares a gain to the initial gross credit. Stop loss compares a loss to that same credit. |
| Skipped and unresolved | A skipped expiry never opened a position. An unresolved position opened and lacks data for a required exit fill; it ends that cohort because later overlap is forbidden. |
| EMA 20/50 cross | The faster 20-period EMA crosses the slower 50-period EMA on completed equity closes. The run fills at the next expected bar's open or records the signal as unfilled when that open is absent. |

See the [v1 requirements](prd.md).
