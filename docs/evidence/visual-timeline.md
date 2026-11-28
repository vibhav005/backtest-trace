---
status: Active
last_reviewed: 2026-11-28
---

# Visual Build Timeline

This timeline shows how Backtest Trace changes from an approved concept into a
working release. Every image must be captured from the real application state on
the named branch or release. Planned screens remain text-only until they exist.

## 01 Foundation

![Backtest Trace foundation screen](images/01-foundation.png)

**Captured:** 2026-11-28 from the reviewed working tree on
`chore/project-scaffold`.

**Reproduced by:** corrected commit
[`b54a56d`](https://github.com/vibhav005/backtest-trace/commit/b54a56d9f22215e28b4072c1038919c565c75b74).

The first executable state establishes the product identity, build sequence,
and four trust principles. It deliberately contains no strategy controls,
charts, trades, or performance claims.

**Proof:** [Issue #1](https://github.com/vibhav005/backtest-trace/issues/1) ·
[PR #13](https://github.com/vibhav005/backtest-trace/pull/13) ·
[passing CI](https://github.com/vibhav005/backtest-trace/actions/runs/46161276896) ·
[scaffold session](sessions/2026-11-28-scaffold.md)

## Planned captures

| Image | Milestone | Capture only when |
| --- | --- | --- |
| `02-data-quality.png` | Canonical data and calendar | A synthetic import shows provenance, coverage, warnings, and blocking errors. |
| `03-strategy-setup.png` | Strategy configuration | Iron Condor and EMA inputs enforce their frozen rules and validation. |
| `04-replay-progress.png` | Deterministic replay | The worker exposes real validation, normalization, replay, and summary progress. |
| `05-results.png` | Explainable results | Weekly, monthly, equity, skipped, and unresolved outcomes are visibly separated. |
| `06-decision-receipt.png` | Trade reconciliation | A real synthetic trade exposes quotes, fills, slippage, fees, and exit reasons. |
| `07-audit-export.png` | Local history and export | A completed run can be reopened and its versioned audit package exported. |
| `08-release.png` | Public release | The deployed build passes production smoke checks at its public URL. |

## Capture rules

- Use only synthetic project-owned data and redact local paths, accounts, and tokens.
- Capture at `1440 × 1600` unless a milestone needs a documented alternate viewport.
- Keep one stable filename per milestone so README links do not churn.
- Record the date, branch or tag, related issue or PR, and what the image proves.
- Never use a mockup, generated result, or unfinished state as release evidence.
- Add narrow-screen and accessibility captures only when they prove a distinct requirement.
