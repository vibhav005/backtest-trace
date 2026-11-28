---
status: In progress
last_reviewed: 2026-11-28
---

# 08 — Automate

[Evidence index](index.md)

A pull-request and `main` GitHub Actions workflow has been authored for frozen
dependency installation, lint, type checking, tests, and build on Node 26.13.1.
Third-party actions are pinned to exact commit SHAs and the workflow grants only
read access to repository contents.

The workflow is still an uncommitted local artifact and has never run. No branch
protection, deployment, scheduled maintenance, or failure/success dry run exists.
This is automation implementation, not automation proof.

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
