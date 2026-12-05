---
status: In progress
last_reviewed: 2026-12-04
---

# 06 — Document

[Evidence index](index.md)

The [documentation index](../index.md) links the product baseline, architecture,
ADRs, engine contracts, delivery plan, and evidence pack. Repository-level
[AGENTS.md](../../AGENTS.md), [README](../../README.md), and
[contribution guidance](../../CONTRIBUTING.md) also exist. This establishes an
in-progress documentation foundation, not a completed lifecycle stage.
The [foundation session record](sessions/2026-11-28-foundation.md) captures its
scope, checks, and explicit non-claims.

The scaffold checkpoint adds a
[dependency register](../architecture/dependency-register.md), exact development
commands, and a [low-fidelity product flow](../design/low-fidelity-flow.md). The
flow remains a draft until it is validated with the intended trader. The
[scaffold session record](sessions/2026-11-28-scaffold.md) records completed
local checks, review corrections, final CI, and the merged foundation
checkpoint. Release proof remains pending.
A read-only local check found no missing relative Markdown link targets; a
repeatable documentation-link command is still required before release.
The [visual build timeline](visual-timeline.md) begins with a real foundation
capture and defines evidence-safe filenames for later application milestones.
The implemented [market-data contract](../engine/data-contract.md) now names the
canonical schema, exact decimal and timestamp boundaries, normalization rules,
and example validation codes. The
[technology stack](../architecture/technology-stack.md) distinguishes the
implemented domain/import modules from planned replay modules.
The [options strategy contract](../engine/options-strategy-contract.md) now maps
its frozen calendar rule to the implemented resolution fields and explicit
unknown/no-fallback outcomes. The
[calendar/DTE session](sessions/2026-11-30-calendar-dte.md) records its completed
review, merge, and CI evidence. The [cost contract](../engine/costs-and-rounding.md)
now links the implemented exact-money, fill, basket, and ledger boundary, while
the [money/execution session](sessions/2026-11-30-money-execution.md) preserves
its local proof, review history, merge, and pinned-runtime verification.
The [options strategy contract](../engine/options-strategy-contract.md),
[synchronized-quote ADR](../architecture/adr/0002-synchronized-option-quotes.md),
and [entry session](sessions/2026-11-30-condor-entry.md) now map Issue #5's merged
selector, exact-leg rules, candidate outcomes, review history, and pinned CI.
The [exit session](sessions/2026-12-01-condor-exit.md) and updated
[options contract](../engine/options-strategy-contract.md) now map Issue #6's
exact-held-leg exits, rational triggers, contextual receipts, unresolved state,
review history, implementation commit, merged PR, issue closure, and pinned CI.
The [equity strategy contract](../engine/equity-strategy-contract.md), [data
contract](../engine/data-contract.md), [cost contract](../engine/costs-and-rounding.md),
and [equity EMA session](sessions/2026-12-02-equity-ema.md) now map Issue #7's
engine, synthetic oracle, exact execution rules, review corrections,
implementation commit, merged PR, issue closure, and pinned-runtime proof. The
session also preserves the failed extra-review capture rather than overstating
its outcome.
The [browser-first ADR](../architecture/adr/0001-browser-first-local-data.md),
[data contract](../engine/data-contract.md), and [local import/worker session](sessions/2026-12-03-local-import-worker.md)
map Issue #8's versioned format, deterministic coverage, synthetic provenance,
typed message order, privacy boundary, review limitation, implementation commit,
merged PR, issue closure, pinned CI, and explicit deferred UI/persistence work.
The [local-record ADR](../architecture/adr/0004-versioned-local-run-records.md)
and [Issue #9 session](sessions/2026-12-03-local-history-audit.md) define the
implemented opt-in persistence and portable receipt contract, implementation
commit, merged PR, issue closure, review limitation, and pinned-runtime evidence
including the main-CI rerun.
The [investigation-desk session](sessions/2026-12-04-investigation-desk.md),
[visual timeline](visual-timeline.md), updated browser-first and local-record
ADRs, and repository README now map Issue #10's UI, real-browser journey,
responsive captures, review corrections, implementation commit, merged PR,
issue closure, and pinned PR/main CI.
Issue #11 adds the implementation module map, release runbook, known limitations,
dependency notices, release test matrix, and automated local-link checking. The
[release-quality session](sessions/2026-12-05-release-quality.md) records the
licence, multi-expiry, and human-check approvals while keeping review and CI gaps
explicit.

## Proof still required

- setup instructions and a runnable example for the implemented application;
- implementation module map and release/operations guidance;
- worked strategy ledgers and limitations verified against executable tests; and
- link, setup, and behavior checks showing the documentation matches the release.

The gate passes only when the release-facing documentation exists and checks show
that the complete set matches the shipped product. Pages should link to a single
source of truth instead of duplicating rules.

**Gate status:** In progress; not passed.
