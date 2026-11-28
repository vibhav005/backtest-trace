---
status: Draft / in progress
last_reviewed: 2026-11-28
---

# 02 — Plan

[Evidence index](index.md)

## Objective

Turn validated needs into an approved, testable product and engineering plan.

## Current evidence

- [V1 product requirements](../product/prd.md) freeze the current scope and
  acceptance criteria; the [glossary](../product/glossary.md) defines its terms.
- The [planned architecture](../architecture/overview.md), three linked ADRs, and
  the [engine contracts](../engine/options-strategy-contract.md) define intended
  boundaries and deterministic behavior. They do not claim implementation.
- The [technology stack](../architecture/technology-stack.md) records the
  proposed free, browser-first implementation and planned module boundaries.
- [Experience principles](../design/experience-principles.md) describe the task
  flow and audit-first presentation direction.
- [Test strategy](../qa/test-strategy.md) supplies draft hand-calculated oracles,
  properties, and browser checks for the frozen strategy contracts.
- [30-day roadmap](../release/roadmap.md) maps the eight stages to stage gates.
- [Model ledger](model-ledger.md) and [skills ledger](skills-ledger.md) define how
  Codex usage will be recorded honestly.

These artifacts form the current design baseline. They are not evidence of user
validation, implementation, test execution, or release, and they contain no
authorization to begin implementation before the Plan gate is accepted.

## Proof required to pass

- intended-trader review of the problem, PRD, assumptions, and success criteria;
- consistency review across the PRD, architecture, ADRs, engine contracts, and
  golden test oracles;
- tested low-fidelity task flow and recorded usability findings;
- source/licence decision for every dataset and planned dependency;
- hand-checked golden options ledger and EMA oracle; and
- accepted vertical-slice implementation plan with a failing test first for each
  behavior.

**Gate status:** Not passed.
