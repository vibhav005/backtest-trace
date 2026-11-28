# Experience Principles

**Status** · V1 design direction

**Last reviewed** · 2026-11-28

## Open at the investigation desk

The first screen opens on the tool. Put **Open the synthetic demo** and **Import a file** next to the NIFTY Iron Condor and equity EMA 20/50 playbooks. Use a compact run form beside the results to keep assumptions visible. The option form starts with blank profit-target and stop-loss fields. A missing value gets a field-level error and blocks the run.

## Keep the rules beside the results

Above the results, show the playbook, dataset, date range, execution timeframe, and modeled costs. Make the chart interval a separate control with a label that tells the user what it changes. Keep the weekly and monthly cohorts visibly distinct. Include completed, skipped, and unresolved expiry counts with the results so the user can see the coverage before reading P&L.

## Make the receipt the main interaction

The option result opens an expiry receipt on click. Lead with the ATM reference and selected strike, actual expiry date, target and actual DTE, and every reason triggered at the exit snapshot. Present four leg rows with entry and exit columns so the user can compare the same contract across the trade. Label buys and sells and show the bid or ask used, quote timestamp, adjusted fill price, quantity, and brokerage. Show gross P&L and net P&L separately, plus the gross return on initial credit that triggered an early exit. Surface missing observations beside the affected leg or event.

The equity result opens a crossover receipt. Show the positive allocation, previous and current EMA 20 and EMA 50 values, signal bar, next expected open, modeled fill, and relevant costs. If that opening observation is absent, show an unfilled signal and its reason instead of implying execution. Preserve the link between the highlighted chart event and its matching row in the ledger.

## Use clear labels and visual restraint

Use the density of an accounting worksheet with room to read. Prefer one primary chart, tabular figures aligned by decimal point, and a detail panel that leaves the result table in view on wide screens. On narrow screens, stack the same sections and keep the receipt reachable from its row. Give every status a text label and make trades and controls reachable by keyboard. Use color to reinforce the signed numbers and labels.

See the [product requirements](../product/prd.md) and [glossary](../product/glossary.md).
