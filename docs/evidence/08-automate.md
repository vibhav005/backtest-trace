---
status: Not started
last_reviewed: 2026-11-28
---

# 08 — Automate

[Evidence index](index.md)

No CI, scheduled task, automated deployment, or maintenance workflow exists.

## Proof required

- GitHub Actions for tests, type checks, build, documentation links, dependency
  review, and licence/security checks;
- protected main-branch rules and required checks;
- reproducible deployment or release workflow with least-privilege permissions;
- scheduled maintenance only where it has a named owner and useful output; and
- a recorded dry run proving each workflow fails and succeeds as intended.

Automation must not receive broker credentials or download restricted market data.
Pin third-party actions and document update ownership.

**Gate status:** Not started.
