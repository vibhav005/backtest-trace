# Contributing to Backtest Trace

## Before Starting

Read the [documentation hub](docs/index.md), the relevant [strategy contract](docs/engine/), and any applicable [architecture decisions](docs/architecture/adr/). Open or select one issue with a narrow outcome and explicit acceptance criteria.

## Change Process

1. Create a focused branch such as `docs/prd`, `feat/options-ledger`, or `fix/ema-fill-timing`.
2. For behavioral work, add a failing test at a public seam before changing the implementation.
3. Make the smallest change that satisfies the documented behavior.
4. Run all applicable checks and capture the exact commands and results.
5. Update documentation and the corresponding [evidence stage](docs/evidence/index.md).
6. Request review and resolve or explicitly decline each actionable finding.

Keep commits reviewable and descriptive. Do not mix formatting, dependency upgrades, and behavioral changes unless the issue requires them.

## Data and Security

Only project-owned synthetic data belongs in the repository. Imported quotes, broker exports, API keys, access tokens, private strategy records, and personally identifiable information must remain outside Git. Public screenshots and test artifacts must use synthetic fixtures.

## Pull Requests

Every PR should explain the problem, governing requirement, change, tests, known limitations, and documentation/evidence updates. UI changes should include responsive and keyboard verification. Simulation changes should include a hand-reconciled fixture or an invariant test.

