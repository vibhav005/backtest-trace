---
status: Not started
last_reviewed: 2026-11-28
---

# 04 — Test

[Evidence index](index.md)

No application test suite or durable application-test output exists yet. The
[test strategy](../qa/test-strategy.md) defines intended coverage, not achieved
coverage. Documentation links were checked during the foundation session, which
does not start or complete the product Test stage.

## Proof required

- fresh CI and local output for unit, golden, property, browser, accessibility,
  type, build, and documentation checks;
- hand review of the golden four-leg ledger and EMA oracle;
- evidence that missing data, closure resolution, synchronized snapshots,
  malformed input, and next-bar fills follow the PRD;
- deterministic rerun and export/import checks; and
- a record of failures found, fixes made, and remaining limitations.

Test results must identify the exact commit and environment. No result may rely on
private or redistributed market data.

**Gate status:** Not started.
