---
status: Active
last_reviewed: 2026-11-30
---

# Model Ledger

Record one row for each material Codex work session. If the exact model identifier
or reasoning level is not visible, say so instead of inferring it.

| Date | Stages | Work | Model | Reasoning effort | Rationale | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-11-28 | Understand, Plan, Document | Concept, PRD, architecture, engine contracts, data-source, skills, QA, roadmap, and evidence-pack planning | Codex (current configured model; exact ID not exposed) | Session default; exact level not exposed | The work combined correctness-sensitive financial assumptions, product scoping, source evaluation, documentation, and cross-document consistency | [Session record](sessions/2026-11-28-foundation.md), [test strategy](../qa/test-strategy.md), [roadmap](../release/roadmap.md) |
| 2026-11-28 | Plan, Build, Test, Document, Automate | Application scaffold, identity UI, dependency register, delivery backlog, local quality checks, and pinned CI workflow | Codex (current configured model; exact ID not exposed) | Session default; exact level not exposed | The checkpoint required coordinated repository and GitHub changes plus explicit separation of provisional local results from durable CI evidence | [Scaffold session](sessions/2026-11-28-scaffold.md) |
| 2026-11-28 | Review | Formal PR #13 review attempt | Codex CLI `gpt-5.5` (configured default; unsupported for connected account) | `xhigh` | The intended independent review did not start because the configured model was rejected; it is preserved as a tooling failure and must be rerun | [PR #13 review session](sessions/2026-11-28-pr13-review.md) |
| 2026-11-28 | Review | Review the uncommitted PR #13 correction set | Codex CLI `gpt-6.2-astra` | `medium` | The narrow documentation and UI-label correction set needed independent verification without spending maximum reasoning; it found two follow-up evidence issues | [PR #13 review session](sessions/2026-11-28-pr13-review.md) |
| 2026-11-28 | Review | Comprehensive review of corrected PR #13 against `main` | Codex CLI `gpt-6.2-astra` | `high` | The 50-file scaffold, security boundary, planning gates, and evidence consistency justified deeper reasoning; it found four P2 and two P3 issues | [PR #13 review session](sessions/2026-11-28-pr13-review.md) |
| 2026-11-28 | Review | Review the second uncommitted PR #13 correction set | Codex CLI `gpt-6.2-astra` | `medium` | The bounded security-test and documentation corrections fit medium reasoning; it found two P2 and two P3 follow-ups | [PR #13 review session](sessions/2026-11-28-pr13-review.md) |
| 2026-11-28 | Review | Full review of correction commit `43a5015` against `main` | Codex CLI `gpt-6.2-astra` | `high` | The full 51-file scaffold and private-data boundary justified deep reasoning; it found four P2 and one P3 follow-up | [PR #13 review session](sessions/2026-11-28-pr13-review.md) |
| 2026-11-28 | Review | Targeted review of correction commit `7cf32dd` | Codex CLI `gpt-6.2-astra` | `medium` | The bounded 12-file correction set fit medium reasoning; it found one P2 case-sensitivity gap in the watcher boundary | [PR #13 review session](sessions/2026-11-28-pr13-review.md) |
| 2026-11-29 | Review | Targeted review of correction commit `9a17c1a` | Codex CLI `gpt-6.2-astra` | `medium` | The bounded final follow-up fit medium reasoning; it accepted the production matcher and found two P2 reliability flaws plus one P3 cleanup flaw in the regression test | [PR #13 review session](sessions/2026-11-28-pr13-review.md) |
| 2026-11-29 | Review | Targeted review of test correction commit `378e6b0` | Codex CLI `gpt-6.2-astra` | `medium` | The test-only readiness and cleanup correction fit medium reasoning; it found one P2 early-scan shortcut in the regression test | [PR #13 review session](sessions/2026-11-28-pr13-review.md) |
| 2026-11-29 | Document, Automate | Reconcile foundation evidence after merge | Codex (current configured model; exact ID not exposed) | Session default; exact level not exposed | The bounded closeout verified the final commit, PR and main CI, merge commit, issue closure, and stale claims without changing application behavior | [Scaffold session](sessions/2026-11-28-scaffold.md), [PR #13 review session](sessions/2026-11-28-pr13-review.md) |
| 2026-11-30 | Build, Test, Document | Implement issue #2 canonical market-data validation and normalization | Codex (current configured model; exact ID not exposed) | Session default; exact level not exposed | The slice combined exact-money parsing, cross-record invariants, deterministic normalization, test-first implementation, and contract documentation | [Canonical-data session](sessions/2026-11-30-canonical-data.md), [market-data contract](../engine/data-contract.md) |
| 2026-11-30 | Review | First independent review of the uncommitted issue #2 implementation | Codex CLI `gpt-6.2-astra` | `high` | The new correctness-sensitive data boundary justified deep review; it found three P1 and five P2 gaps that received tests and corrections | [Canonical-data session](sessions/2026-11-30-canonical-data.md) |
| 2026-11-30 | Review | Second independent review of the corrected issue #2 implementation | Codex CLI `gpt-6.2-astra` | `high` | The corrected cross-record validator needed a full verification pass; it found three P2 behavior gaps and two P3 documentation/evidence gaps | [Canonical-data session](sessions/2026-11-30-canonical-data.md) |
| 2026-11-30 | Review | Final independent review of the corrected issue #2 implementation | Codex CLI `gpt-6.2-astra` | `high` | The completed coverage-report boundary needed a final adversarial pass; it found two P2 behavior defects and one P3 evidence gap that received tests and corrections | [Canonical-data session](sessions/2026-11-30-canonical-data.md) |

Future entries must include the task boundary and explain why the chosen reasoning
effort fit that work. Link the resulting commit, PR, review, test run, or document.
Do not retroactively assign a model name that the session did not expose.
