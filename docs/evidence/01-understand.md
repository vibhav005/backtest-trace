---
status: Draft / in progress
last_reviewed: 2026-11-28
---

# 01 — Understand

[Evidence index](index.md)

## Objective

Confirm the intended trader's real workflow and define the problem independently
of a preferred implementation.

## Current evidence

- The sponsor described a father-focused backtesting need and selected a NIFTY
  Iron Condor 14-to-4 DTE workflow plus a separate EMA20/50 equity workflow for
  further definition. The current framing is captured in the
  [problem and product concept](../product/problem.md).
- Planning identified trust, replayability, explicit assumptions, private data,
  and market-data licensing as primary risks.
- The current [browser-first data decision](../architecture/adr/0001-browser-first-local-data.md)
  constrains the public demonstration to deterministic synthetic data and keeps
  permitted user data in a private, local import.
- Relevant agent skills and data-provider constraints were researched during the
  planning conversation. The intended data source and its permitted use still
  require source-specific evidence before a real-data workflow can ship.

The linked documents are planning evidence, not user validation. The intended
trader has not yet been interviewed and no usability observation has been
recorded.

## Proof required to pass

- dated interview notes and consent-safe summary;
- current workflow, pain points, alternatives, and two concrete scenarios;
- agreed problem statement, users, non-goals, and measurable success criteria;
- assumptions and regulatory/data constraints with primary sources; and
- explicit validation or rejection of the proposed product concept.

**Gate status:** Not passed.
