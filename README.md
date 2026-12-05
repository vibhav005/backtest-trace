# Backtest Trace

**Trace every rule, fill, fee, and result.**

**Status** · Release-candidate hardening in progress

**Last reviewed** · 2026-12-04

Backtest Trace is an explainable strategy-backtesting project for a trader who
wants to see how each rule produced every simulated trade. V1 centers on a
mechanical NIFTY Iron Condor and includes a separate equities playbook for EMA
20/50 crossovers.

It is an explainable research tool, not a broker, signal service, or source of
investment advice. Modeled results are not broker contract notes.

The main screen is an investigation desk. A user can choose a playbook
and dataset, confirm the assumptions, run the backtest, and open a trade to
reconcile its fills and costs. Weekly, monthly, and equity drafts remain separate,
and the receipt shows skipped, unresolved, and completed outcomes honestly.

The current application imports canonical JSON locally, runs both deterministic
engines in native workers, explains result and gap states, reconciles exact-money
ledgers, and supports opt-in browser history plus portable audit export.

## Visual build journey

[![Backtest Trace investigation desk](docs/evidence/images/02-investigation-desk.png)](docs/evidence/visual-timeline.md)

**Milestone 02 · Investigation desk:** the working local-first journey joins
data quality, strategy settings, replay evidence, ledgers, history, and export.
The [visual timeline](docs/evidence/visual-timeline.md) preserves both milestones.

## V1 at a glance

- **NIFTY Iron Condor** opens one historical lot from 09:45 IST on the resolved 14-DTE entry session. It exits at the first qualifying target, stop, or scheduled 4-DTE close from 15:15 IST. Both threshold percentages are explicit run inputs.
- **Equity EMA 20/50** evaluates completed-close crossovers in an independent long-only run. An upward cross enters long and a downward cross closes to flat, with fills at the next expected bar's open and an explicit rupee allocation.
- **Data** comes from a project-owned synthetic demo or canonical JSON selected on the user’s device. The public repository and demo contain synthetic records only.
- **Evidence** comes from an inspectable ledger, hand-reconcilable fixtures, deterministic receipts, and repeatable runs with their assumptions attached.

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
pnpm check:docs
pnpm check:privacy
pnpm check:licenses
pnpm build
pnpm check:bundle
pnpm check
```

`pnpm check` runs the complete local release gate, including the Chrome journey,
documentation links, privacy, dependency licences, and bundle budgets. Set
`CHROME_PATH` if Chrome is not in a detected standard location. CI on pinned
Node 26.13.1 is authoritative.

Load either built-in synthetic playbook, enter the required thresholds or
allocation, run the replay, inspect the receipt, and optionally save or export
it. See the [module map](docs/architecture/module-map.md), [test matrix](docs/qa/release-test-matrix.md),
and [known limitations](docs/release/known-limitations.md).

## License

Backtest Trace is available under the [MIT License](LICENSE).
