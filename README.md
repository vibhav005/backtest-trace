# Backtest Trace

**Trace every rule, fill, fee, and result.**

**Status** · Investigation desk implemented; release hardening in progress

**Last reviewed** · 2026-12-04

Backtest Trace is an explainable strategy-backtesting project for a trader who
wants to see how each rule produced every simulated trade. V1 centers on a
mechanical NIFTY Iron Condor and includes a separate equities playbook for EMA
20/50 crossovers.

It is an explainable research tool, not a broker, signal service, or source of
investment advice. Modeled results are not broker contract notes.

The main screen is an investigation desk. A user can choose a playbook
and dataset, confirm the assumptions, run the backtest, and open a trade to
reconcile its fills and costs. The planned Iron Condor report will keep weekly
and monthly expiry results in separate cohorts and show skipped and unresolved
cases alongside completed trades.

The current application imports canonical JSON locally, runs both deterministic
engines in native workers, explains result and gap states, reconciles exact-money
ledgers, and supports opt-in browser history plus portable audit export.

## Visual build journey

[![Backtest Trace investigation desk](docs/evidence/images/02-investigation-desk.png)](docs/evidence/visual-timeline.md)

**Milestone 02 · Investigation desk:** the working local-first journey joins
data quality, strategy settings, replay evidence, ledgers, history, and export.
The [visual timeline](docs/evidence/visual-timeline.md) preserves both milestones.

## V1 at a glance

- **NIFTY Iron Condor** will open one historical lot from 09:45 IST on the 14-DTE entry session. The run will exit at its first qualifying profit target, stop loss, or scheduled 4-DTE close from 15:15 IST. Both threshold percentages are required for each run.
- **Equity EMA 20/50** will evaluate closed-bar crossovers in an independent long-only run. An upward cross enters long and a downward cross closes to flat, with fills at the next expected bar's open and an explicit rupee allocation.
- **Data** will come from an original synthetic demo or a compatible file imported on the user’s device. The public repository and demo will use synthetic records.
- **Evidence** will come from an inspectable trade ledger, hand-reconciled fixtures, and repeatable runs with their inputs and assumptions attached.

## Start here

- [Documentation hub](docs/index.md)
- [Problem and validation plan](docs/product/problem.md)
- [V1 requirements and acceptance criteria](docs/product/prd.md)
- [Architecture and technology stack](docs/architecture/overview.md)
- [Dependency register](docs/architecture/dependency-register.md)
- [Glossary](docs/product/glossary.md)
- [Experience principles](docs/design/experience-principles.md)
- [Low-fidelity user flow](docs/design/low-fidelity-flow.md)
- [Delivery backlog](docs/release/backlog.md)
- [Codex evidence pack](docs/evidence/index.md)
- [Visual build timeline](docs/evidence/visual-timeline.md)

## Development

Use Node.js `26.13.1` LTS from `.node-version` and pnpm `11.5.0`.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

The verification commands are:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:browser
pnpm build
pnpm check
```

`pnpm check` runs the same lint, type, test, and build gates required by CI. The
separate required browser gate uses installed Google Chrome; set `CHROME_PATH`
if it is not in a standard platform location. CI verifies Chrome before running it.
foundation has one identity test and two Vite privacy-boundary tests; strategy
tests begin with their behavior issues.
