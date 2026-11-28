---
status: In progress
last_reviewed: 2026-11-29
---

# 08 — Automate

[Evidence index](index.md)

A pull-request and `main` GitHub Actions workflow has been authored for frozen
dependency installation, lint, type checking, tests, and build on Node 26.13.1.
Third-party actions are pinned to exact commit SHAs and the workflow grants only
read access to repository contents.

The workflow is present in correction commit
[`378e6b0`](https://github.com/vibhav005/backtest-trace/commit/378e6b0268361c0c773c30559c9269a093a63a1f).
Its [pull-request run](https://github.com/vibhav005/backtest-trace/actions/runs/46177013235)
passed on the pinned runtime. No branch protection, deployment, scheduled
maintenance, or deliberate failure dry run exists, so the Automate gate remains
in progress.

## Proof required

- GitHub Actions for tests, type checks, build, documentation links, dependency
  review, and licence/security checks;
- protected main-branch rules and required checks;
- reproducible deployment or release workflow with least-privilege permissions;
- scheduled maintenance only where it has a named owner and useful output; and
- a recorded dry run proving each workflow fails and succeeds as intended.

Automation must not receive broker credentials or download restricted market data.
Pin third-party actions and document update ownership.

**Gate status:** In progress; not passed.
