---
status: Active
last_reviewed: 2026-12-04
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
[`b44f089`](https://github.com/vibhav005/backtest-trace/commit/b44f0898eb829f75942bd182405271bd7f608df4).

The first executable state establishes the product identity, build sequence,
and four trust principles. It deliberately contains no strategy controls,
charts, trades, or performance claims.

**Proof:** [closed issue #1](https://github.com/vibhav005/backtest-trace/issues/1) ·
[merged PR #13](https://github.com/vibhav005/backtest-trace/pull/13) ·
[PR CI](https://github.com/vibhav005/backtest-trace/actions/runs/46177795545) ·
[merge commit](https://github.com/vibhav005/backtest-trace/commit/0cc4273e97689e41b0febca1878d9d7af0e1decb) ·
[main CI](https://github.com/vibhav005/backtest-trace/actions/runs/46177867947) ·
[scaffold session](sessions/2026-11-28-scaffold.md)

## 02 Investigation desk

![Backtest Trace investigation desk](images/02-investigation-desk.png)

**Captured:** 2026-12-04 from the local working tree on
`feat/investigation-desk` at a 1440-pixel desktop viewport.

The first product workspace joins synthetic canonical data, separate weekly,
monthly, and equity playbooks, visible settings, and the run entry point. It is
a real application render, not a mockup. The screenshot intentionally makes no
performance claim and contains no imported market data.

## 03 Narrow investigation desk

![Backtest Trace investigation desk at a narrow viewport](images/03-investigation-desk-narrow.png)

**Captured:** 2026-12-04 from the same working tree at a 390-CSS-pixel viewport.

This distinct capture proves that the workspace becomes a single readable
column. The first narrow capture exposed horizontal overflow from the semantic
playbook fieldset; the retained image was made only after that defect was fixed.

**Durable proof:** implementation
[`f941480`](https://github.com/vibhav005/backtest-trace/commit/f941480810d53238733515a965eabab75e43fec7),
[PR #31](https://github.com/vibhav005/backtest-trace/pull/31), merge
[`ab2a30c`](https://github.com/vibhav005/backtest-trace/commit/ab2a30c25a86c1e09b4d1b0c3cdd3a35d5b6d1b3), and
[main CI](https://github.com/vibhav005/backtest-trace/actions/runs/47279512955).
See the [investigation-desk session](sessions/2026-12-04-investigation-desk.md).

## Planned captures

| Image | Milestone | Capture only when |
| --- | --- | --- |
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
