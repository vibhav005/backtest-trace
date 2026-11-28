---
status: Draft
last_reviewed: 2026-11-28
---

# 30-Day Roadmap

The challenge window runs from the workshop attendance date, 2026-11-28, through
2026-12-28, interpreted in `Asia/Kolkata`. This plan favors one trustworthy,
reproducible research workflow over broad strategy coverage. The sponsor
authorized the application scaffold on 2026-11-28. Strategy behavior begins only
after the remaining Plan-gate proof is recorded.

The approved planning baseline is the [v1 PRD](../product/prd.md),
[architecture](../architecture/overview.md), and linked
[engine contracts](../index.md#engine-contracts). Their frozen or baseline labels
describe intended behavior, not completed validation or implementation.

## Days 1–6: Understand and Plan

- **Days 1–2:** Interview the intended trader. Capture the current Iron Condor
  workflow, one good outcome, one failure, decisions made at 14 and 4 DTE, and
  what would make a result trustworthy.
- **Day 3:** Validate the documented problem statement, non-goals, success
  measures, privacy position, synthetic-demo decision, and real-data import
  constraints with the intended trader; revise the baseline if evidence differs.
- **Days 4–5:** Review and accept the PRD, glossary, architecture, data contract,
  technology stack, simulation assumptions, UX direction, test oracles, and key
  ADRs as one consistent set. Resolve every discrepancy found against the
  [test strategy](../qa/test-strategy.md).
- **Day 6:** Validate the low-fidelity critical journey with the intended trader,
  break the work into vertical slices with acceptance tests, and create the
  initial model, skills, and lifecycle evidence entries.

**Gate P — Plan approved:** intended-trader validation; accepted PRD,
architecture, and critical journey; hand-checked options ledger and EMA oracle;
accepted data licence boundary; testable acceptance criteria; no open
core-simulation decisions.

## Days 7–17: Build the trustworthy core

- **Days 7–9:** Add baseline CI, then build test-first data validation,
  normalization, session calendar, and deterministic dataset identity.
- **Days 10–12:** Test-first EMA20/50 signal and contract/expiry selection.
- **Days 13–15:** Four-leg execution, cash/position ledger, costs, slippage, and
  14-to-4 DTE lifecycle.
- **Days 16–17:** Metrics, assumption manifest, report export, and local-only CSV
  import. End each slice with review and fresh verification.

**Gate B — Core complete:** all golden and property tests pass; every result
reconciles to its ledger; no future data is read; malformed inputs fail clearly.

## Days 18–21: Build the product experience

- **Day 18:** Revalidate the implemented task flow with the intended trader.
- **Days 19–20:** Implement the run setup, result explanation, event timeline,
  trade ledger, assumptions, and error/empty states using the approved design.
- **Day 21:** Responsive, keyboard, contrast, motion, and chart-alternative pass.

**Gate U — Usable:** the trader can complete the critical journey without help
and can explain one result using the on-screen ledger and assumptions.

## Days 22–26: Test, Review, and Document

- **Days 22–23:** Run the full golden, property, integration, browser,
  accessibility, performance, type, build, and documentation checks in CI. Run
  an adversarial missing-data session.
- **Day 24:** Independent Codex review, security/privacy review, dependency and
  licence check. Resolve or explicitly accept every finding.
- **Days 25–26:** Complete setup, architecture, methodology, data contract,
  limitations, ADRs, glossary, contributor guide, and evidence links.

**Gate R — Release candidate:** fresh CI evidence, zero unresolved critical or
high findings, documentation matches behavior, and the repository contains only
synthetic demonstration data.

## Days 27–30: Ship and Automate

This phase is bounded by the confirmed calendar-month deadline. If that date
falls before nominal Day 30, move these milestones earlier rather than extending
the challenge window.

- **Day 27:** Deploy the static public demo or publish a runnable release; execute
  production smoke tests and tag the candidate.
- **Day 28:** Automate the deployment path and useful scheduled smoke or
  maintenance checks; verify least-privilege permissions and branch protection.
- **Day 29:** Rehearse the judge journey and audit every evidence-pack claim.
- **Final available day:** Buffer for defects, final tagged release, submission
  links, and a short post-release monitoring plan, due by the earlier of nominal
  Day 30 and the confirmed submission deadline.

**Gate S — Submitted:** public repository and history, AGENTS.md, live URL or
runnable release, reproducible setup, tagged source, and a complete evidence pack
whose claims point to durable proof.

[Delivery backlog](backlog.md) · [Evidence pack](../evidence/index.md)
