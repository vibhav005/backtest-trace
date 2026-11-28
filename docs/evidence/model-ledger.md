---
status: Active
last_reviewed: 2026-11-28
---

# Model Ledger

Record one row for each material Codex work session. If the exact model identifier
or reasoning level is not visible, say so instead of inferring it.

| Date | Stages | Work | Model | Reasoning effort | Rationale | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-11-28 | Understand, Plan, Document | Concept, PRD, architecture, engine contracts, data-source, skills, QA, roadmap, and evidence-pack planning | Codex (current configured model; exact ID not exposed) | Session default; exact level not exposed | The work combined correctness-sensitive financial assumptions, product scoping, source evaluation, documentation, and cross-document consistency | [Session record](sessions/2026-11-28-foundation.md), [test strategy](../qa/test-strategy.md), [roadmap](../release/roadmap.md) |
| 2026-11-28 | Plan, Build, Test, Document, Automate | Application scaffold, identity UI, dependency register, delivery backlog, local quality checks, and pinned CI workflow | Codex (current configured model; exact ID not exposed) | Session default; exact level not exposed | The checkpoint required coordinated repository and GitHub changes plus explicit separation of provisional local results from durable CI evidence | [Scaffold session](sessions/2026-11-28-scaffold.md) |

Future entries must include the task boundary and explain why the chosen reasoning
effort fit that work. Link the resulting commit, PR, review, test run, or document.
Do not retroactively assign a model name that the session did not expose.
