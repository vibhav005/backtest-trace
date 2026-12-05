# Backtest Trace Documentation

**Status:** Draft
**Last reviewed:** 2026-12-05

This is the navigation hub and source-of-truth map for Backtest Trace. The
product is an options-first, browser-based strategy-backtesting workbench that
makes every decision, simulated fill, cost, and data limitation auditable.
Documentation is part of the deliverable and changes through the same review
process as code.

## Product

- [Problem and product concept](product/problem.md)
- [Product requirements](product/prd.md)
- [Domain glossary](product/glossary.md)
- [Experience principles](design/experience-principles.md)
- [Low-fidelity user flow](design/low-fidelity-flow.md)
- [Guided research workbench](design/guided-research-workbench.md)

## Architecture

- [System overview](architecture/overview.md)
- [Technology stack](architecture/technology-stack.md)
- [Implementation module map](architecture/module-map.md)
- [Dependency register](architecture/dependency-register.md)
- [Dependency licence and notice review](architecture/dependency-notices.md)
- [Browser-first and local-data decision](architecture/adr/0001-browser-first-local-data.md)
- [Synchronized option-quotes decision](architecture/adr/0002-synchronized-option-quotes.md)
- [Deterministic execution and money decision](architecture/adr/0003-deterministic-execution-and-money.md)
- [Versioned local run records and audit packages](architecture/adr/0004-versioned-local-run-records.md)

## Engine Contracts

- [NIFTY Iron Condor contract](engine/options-strategy-contract.md)
- [EMA 20/50 equity contract](engine/equity-strategy-contract.md)
- [Canonical data contract](engine/data-contract.md)
- [Costs and rounding](engine/costs-and-rounding.md)

## Delivery

- [Test strategy](qa/test-strategy.md)
- [Release test matrix](qa/release-test-matrix.md)
- [One-month roadmap](release/roadmap.md)
- [Delivery backlog](release/backlog.md)
- [Setup and release runbook](release/runbook.md)
- [Known limitations](release/known-limitations.md)
- [Codex Evidence Pack](evidence/index.md)
- [Visual build timeline](evidence/visual-timeline.md)

## Documentation Rules

Each behavioral concept must connect a requirement or ADR, an executable test, and an implementation module. Architecture pages describe intended boundaries until code exists and must not imply that planned modules are already implemented. Evidence pages report completed work only; planned proof is labelled separately.

