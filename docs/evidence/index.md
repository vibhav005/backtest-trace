---
status: Draft
last_reviewed: 2026-12-05
---

# Codex Evidence Pack

This pack tracks what actually happened across the eight challenge stages. It is
an index, not a claim of completion. Commit links, test logs, reviews, screenshots,
and release URLs will be added only after they exist.

| Stage | Status | Evidence page |
| --- | --- | --- |
| Understand | In progress — requirements approved | [01 — Understand](01-understand.md) |
| Plan | In progress — PRD approved, backlog published | [02 — Plan](02-plan.md) |
| Build | In progress — Issue #10 investigation desk merged | [03 — Build](03-build.md) |
| Test | Passed for v1 release candidate — local, PR, and main gates green | [04 — Test](04-test.md) |
| Review | In progress — Issue #11 findings corrected; security review incomplete | [05 — Review](05-review.md) |
| Document | Passed for v1 release candidate — guides and evidence linked | [06 — Document](06-document.md) |
| Ship | Not started | [07 — Ship](07-ship.md) |
| Automate | In progress — Issue #11 release gate passed PR and main CI | [08 — Automate](08-automate.md) |

## Supporting ledgers

- [Visual build timeline](visual-timeline.md) records real application states
  from the foundation through the public release without fabricating future UI.
- [2026-11-28 documentation foundation session](sessions/2026-11-28-foundation.md)
  records the artifacts, capabilities, checks, and non-claims from the initial
  repository session.
- [2026-11-28 application scaffold session](sessions/2026-11-28-scaffold.md)
  records the first code, local checks, corrections, and pinned-runtime CI proof.
- [2026-11-28 PR #13 review session](sessions/2026-11-28-pr13-review.md)
  records findings, resolutions, the failed formal-review attempt, and the
  completed merge outcome and review history.
- [2026-11-30 canonical-data session](sessions/2026-11-30-canonical-data.md)
  records issue #2's contract decisions, red-green tests, local verification,
  and explicit proof boundary.
- [2026-11-30 calendar/DTE session](sessions/2026-11-30-calendar-dte.md)
  records issue #3's pure resolver, synthetic oracle, red-green tests, reviews,
  merge, and pinned-runtime verification.
- [2026-11-30 money/execution session](sessions/2026-11-30-money-execution.md)
  records issue #4's exact arithmetic, golden ledger, failing tests, local gate,
  independent review, merge, and pinned-runtime verification.
- [2026-11-30 Iron Condor entry session](sessions/2026-11-30-condor-entry.md)
  records issue #5's selector contract, synthetic oracle, red/green tests,
  review corrections, merge, and pinned-runtime verification.
- [2026-12-01 Iron Condor exit session](sessions/2026-12-01-condor-exit.md)
  records issue #6's exit contract, exact-held-leg receipts, red/green tests,
  review corrections, merge, and pinned-runtime verification.
- [2026-12-02 equity EMA session](sessions/2026-12-02-equity-ema.md) records
  issue #7's fixed-point indicator contract, next-open execution, red/green
  tests, review corrections and limitation, merge, and pinned-runtime proof.
- [2026-12-03 local import and worker session](sessions/2026-12-03-local-import-worker.md)
  records issue #8's versioned local format, coverage report, synthetic demos,
  worker protocol, red-green tests, privacy boundary, review limitation, merge,
  pinned-runtime proof, and deferred scope.
- [2026-12-03 local history and audit session](sessions/2026-12-03-local-history-audit.md)
  records issue #9's record contract, red-green tests, opt-in persistence,
  portable exact-money export, review limitation, merge, issue closure, and
  pinned-runtime proof including the main-CI rerun.
- [2026-12-04 investigation-desk session](sessions/2026-12-04-investigation-desk.md)
  records intended-trader flow approval, the test-first browser UI, responsive
  captures, review corrections, merge, issue closure, and pinned-runtime proof.
- [2026-12-05 release-quality session](sessions/2026-12-05-release-quality.md)
  records the expanded release gate, review corrections, privacy hardening,
  documentation, local results, owner decisions, and unclaimed proof.
- [2026-12-05 guided-workbench session](sessions/2026-12-05-guided-workbench.md)
  records the first-use redesign, skill influence, test-first sequence,
  responsive and accessibility corrections, and current verification boundary.
- [Documentation index](../index.md) maps the current product, architecture,
  engine, delivery, and evidence sources of truth. Its existence is planning
  evidence; it does not by itself complete the Document stage.
- [Model ledger](model-ledger.md) records the configured Codex model label,
  reasoning setting when visible, rationale, task, and resulting evidence.
- [Skills ledger](skills-ledger.md) distinguishes skills actually used from those
  merely vetted or planned.
- [Test strategy](../qa/test-strategy.md) defines future quality proof.
- [30-day roadmap](../release/roadmap.md) defines stage gates.

## Evidence rules

Every completion claim must link to durable proof such as a commit, pull request,
fresh command output, review finding, release, or deployed smoke test. Record the
date and exact scope. Mark gaps and failed experiments; do not rewrite history.
Redact account data, API credentials, private prompts, and personal information.
Use synthetic market data in public screenshots and artifacts. Model and skill
names must reflect observed configuration rather than guesses.
