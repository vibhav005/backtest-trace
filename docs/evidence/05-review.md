---
status: In progress
last_reviewed: 2026-12-04
---

# 05 — Review

[Evidence index](index.md)

Reviews of [PR #13](https://github.com/vibhav005/backtest-trace/pull/13)
covered scaffold correctness, reproducibility, UI accessibility, evidence
truthfulness, sensitive-data exposure, planning consistency, and scope. The
first two correction rounds were committed as
[`b54a56d`](https://github.com/vibhav005/backtest-trace/commit/b54a56d9f22215e28b4072c1038919c565c75b74),
whose [pinned-runtime CI](https://github.com/vibhav005/backtest-trace/actions/runs/46161276896)
passed. See the [review session](sessions/2026-11-28-pr13-review.md).

An earlier focused CI, dependency, and security review found no actionable issue
within its narrower scope. It left licence choice, deployment base-path
configuration, and a live registry audit as non-blocking release work already
routed to later issues. The later high-effort review then exposed the Vite
private-data serving boundary recorded below.

A formal Codex CLI review attempt failed before analysis because its configured
`gpt-5.5` model was unsupported for the connected account. That attempt is
recorded as a tooling failure, not a completed review. A supported
`gpt-6.2-astra` correction review at `medium` reasoning found two follow-up
evidence issues. A subsequent full review at `high` reasoning found four P2 and
two P3 issues, including a development-server private-data boundary. Those six
corrections received a `medium` correction review, which found two P2 and two P3
follow-ups. A final local audit then found one P3 cleanup weakness in the runtime
privacy test. Those corrections landed in
[`43a5015`](https://github.com/vibhav005/backtest-trace/commit/43a50159fda69ac6c494eb1e1b0f8a78301736da),
whose [pinned-runtime CI](https://github.com/vibhav005/backtest-trace/actions/runs/46174313891)
passed. A fifth `high` review against that commit found four P2 issues and one
P3 evidence issue. A follow-up audit found one P3 test-cache cleanup race. Their
corrections landed in
[`7cf32dd`](https://github.com/vibhav005/backtest-trace/commit/7cf32ddbbd3c430c69e240a01c3b0a38ab592adf),
whose [pinned-runtime CI](https://github.com/vibhav005/backtest-trace/actions/runs/46175423036)
passed. A sixth targeted `medium` review found one P2 mixed-case watcher gap;
that follow-up landed in
[`9a17c1a`](https://github.com/vibhav005/backtest-trace/commit/9a17c1a1bd8e6ee72a90d837f0fbf8d0abd870e3),
whose [pinned-runtime CI](https://github.com/vibhav005/backtest-trace/actions/runs/46176249918)
passed. A seventh targeted `medium` review accepted the production matcher and
found two P2 reliability flaws plus one P3 cleanup flaw in the test harness.
Their correction landed in
[`378e6b0`](https://github.com/vibhav005/backtest-trace/commit/378e6b0268361c0c773c30559c9269a093a63a1f),
whose [pinned-runtime CI](https://github.com/vibhav005/backtest-trace/actions/runs/46177013235)
passed. An eighth targeted `medium` review found one P2 partial-scan shortcut in
the regression test. Its correction landed in
[`b44f089`](https://github.com/vibhav005/backtest-trace/commit/b44f0898eb829f75942bd182405271bd7f608df4).
A bounded final audit reported no remaining blocker, and the pinned-runtime
[pull-request CI](https://github.com/vibhav005/backtest-trace/actions/runs/46177795545)
passed. [PR #13](https://github.com/vibhav005/backtest-trace/pull/13) merged as
[`0cc4273`](https://github.com/vibhav005/backtest-trace/commit/0cc4273e97689e41b0febca1878d9d7af0e1decb),
whose [main-branch CI](https://github.com/vibhav005/backtest-trace/actions/runs/46177867947)
also passed.

## Proof required

- independent Codex review of a precise commit range against the PRD;
- categorized findings with file/line evidence and a resolution for each;
- simulation-correctness review for look-ahead, fill bias, P&L, costs, rounding,
  and data leakage;
- security, privacy, dependency, licence, and accessibility reviews; and
- a second verification pass after material fixes.

Accepted risks must name an owner and rationale. “No findings” is credible only
when review scope and commands are preserved.

## Canonical-data review checkpoint

Issue #2 received three independent read-only Codex CLI reviews using
`gpt-6.2-astra` at `high` reasoning. The first reported three P1 and five P2
findings; tests and narrow corrections addressed all eight. The second reported
three P2 validator gaps and two P3 documentation/evidence gaps. Three new tests
reproduced the validator findings before correction. The final review reported
two P2 coverage-report defects and one P3 evidence gap; two additional failing
tests drove the behavior corrections. The exact findings, resolutions, command,
and remaining pinned-runtime CI boundary are recorded in the
[canonical-data session](sessions/2026-11-30-canonical-data.md).

A custom-prompt invocation combined with `--uncommitted` failed at CLI argument
validation and performed no review. A later rerun inside the restricted sandbox
failed to initialize its local runtime; the same supported command then ran
read-only after approval. Neither tooling failure is counted as review evidence.

The reviewed implementation landed in
[`46becf0`](https://github.com/vibhav005/backtest-trace/commit/46becf0ad89c82de83df7d7e78e2cfe9d5a85548).
[PR #15](https://github.com/vibhav005/backtest-trace/pull/15) preserved the
tests-first summary, review history, limitations, and local result. Its pinned
[CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46370583547)
passed before the PR merged as
[`5b6d774`](https://github.com/vibhav005/backtest-trace/commit/5b6d774ec9b992b9906e8b19be76ded9e4bb0b04).

**Gate status:** In progress; the foundation, canonical-data, and calendar/DTE
review checkpoints are complete, while simulation-specific review remains future
work.

## Calendar/DTE review checkpoint

Issue #3 received a read-only Codex CLI review using `gpt-6.2-astra` at `high`
reasoning. It found two P2 behavior defects and two P3 boundary/evidence defects.
Regression tests reproduced the findings before correction: confirmed-closed
expiries are now rejected, `rolled` records only a successful fallback,
unrepresentable targets fail deterministically, and the oracle includes an open
expiry plus synthetic contract metadata. The exact command and results are in
the [calendar/DTE session](sessions/2026-11-30-calendar-dte.md).

The corrected high-reasoning review then found one P2 repeated-calendar-index
cost and one P3 weekend-oracle metadata gap. A failing regression now prevents a
full calendar scan; binary search uses normalized ordering, and the weekend roll
reads its expiry from a second synthetic contract.

The final high-reasoning review found no resolution defect and two P3 evidence
improvements. The lookup regression now bounds numeric row reads across more
than 500 records, and the session record links directly to its implementation
artifacts. The review checkpoint is complete. The reviewed implementation landed
as
[`1b8dfa9`](https://github.com/vibhav005/backtest-trace/commit/1b8dfa953bf74242fdea0a5124ad9a19ba0b5388),
and [PR #17](https://github.com/vibhav005/backtest-trace/pull/17) passed its
[pinned-runtime CI](https://github.com/vibhav005/backtest-trace/actions/runs/46394800776)
before merging as
[`52c897f`](https://github.com/vibhav005/backtest-trace/commit/52c897f51b2716dbaa717bbebe150bb4c3131326).

## Execution-money review checkpoint

Issue #4 received a read-only Codex CLI review using `gpt-6.2-astra` at `high`
reasoning. It found four P2 correctness defects and one P3 evidence gap. New
tests reproduced all behavioral findings: quotes must already align to their
contract tick, an exit must reverse an explicit held basket, ledger quantities
must remain positive safe integers, and open-position ordering must use a
locale-independent comparison. The evidence pages now link the implementation
and golden oracle. Exact findings and corrections are recorded in the
[money/execution session](sessions/2026-11-30-money-execution.md).

The corrected high-reasoning review found three further P2 close-boundary gaps.
New failing assertions now require a close timestamp strictly after entry,
preserve each held contract's tick, and reject order IDs already used by the
opening basket. All three were corrected without adding strategy-trigger logic.

The third high-reasoning review found two P2 public-API gaps and one P3 evidence
gap. Exact timestamp validation now rejects offset-free inputs before fill
creation, and close validation proves the complete held opening was one atomic,
synchronized basket. The evidence session now records the full gate after those
corrections rather than relying on an earlier run.

The fourth high-reasoning review found two P2 atomic-constructor gaps. Held
fills are now verified against their recorded quote side, tick, adverse basis
points, and brokerage before closing. Basket synchronization compares parsed
instants, so canonical timestamps with or without `.000` remain equivalent.

The fifth high-reasoning review found three P2 configuration and reconciliation
gaps. Closing now inherits and enforces the opening basket's effective slippage
and brokerage, all opening legs must share those settings, and ledger summaries
reject option or direct prices that their recorded model inputs cannot produce.

The bounded sixth high-reasoning review found five P2 runtime and audit-integrity
gaps plus two P3 documentation gaps. Runtime sides and opening phases are now
validated, direct and option audit fields are retained and checked, unknown fill
kinds fail closed, and the cost/clamp contracts distinguish frozen strategy
defaults from primitive configuration. Review findings are resolved locally.

The reviewed implementation landed as
[`1cc9cc3`](https://github.com/vibhav005/backtest-trace/commit/1cc9cc38e75525a741ccde53e9b8f5e478f98540).
[PR #19](https://github.com/vibhav005/backtest-trace/pull/19) passed its
[pinned-runtime CI](https://github.com/vibhav005/backtest-trace/actions/runs/46448630107)
before merging as
[`03e5b13`](https://github.com/vibhav005/backtest-trace/commit/03e5b13b7e121bd020745684441a642e5d2edb63).

**Gate status:** In progress; the execution-money review checkpoint is complete.
Later simulation-specific review remains future work.

## Iron Condor entry review checkpoint

Issue #5 received a read-only Codex CLI review using `gpt-6.2-astra` at `high`
reasoning. It found one P1 and five P2 gaps. Seven focused tests reproduced the
behavioral findings before correction. The selector now verifies the supplied
14-DTE resolution against the same dataset, uses a collision-free nested quote
index, rejects non-string percentage inputs, reports the affected leg, and uses
a canonically valid synthetic oracle with a discriminating expiry/series test.
Exact commands, findings, and durable merge evidence are in the
[Iron Condor entry session](sessions/2026-11-30-condor-entry.md).

The corrected high-reasoning review found one P2 repeated full-history quote
index cost, two P2 coverage weaknesses, and two P3 fixture weaknesses. A failing
read-count regression now proves one quote index per immutable dataset. The
forged-roll, 09:45 boundary, reversed-order ATM tie, and missing-contract tests
now distinguish the required behavior from plausible regressions.

The final bounded high-reasoning audit reported no PR-blocking defect. It also
confirmed that two distinct expiries selected their own snapshots while sharing
one cached quote index.

The reviewed implementation landed as
[`b35cd08`](https://github.com/vibhav005/backtest-trace/commit/b35cd08f43be46ca429f2ee0bff1e426d9d3a9e2).
[PR #21](https://github.com/vibhav005/backtest-trace/pull/21) passed its
[pinned-runtime CI](https://github.com/vibhav005/backtest-trace/actions/runs/46609307906)
before merging as
[`0d4a701`](https://github.com/vibhav005/backtest-trace/commit/0d4a701bbd6905cca4f4f6d971f40e3690022788).

**Gate status:** In progress; the Iron Condor entry review checkpoint is complete
and verified on pinned CI. Later simulation-specific review remains future work.

## Iron Condor exit review checkpoint

Issue #6 received four read-only Codex CLI reviews using `gpt-6.2-astra` at
`high` reasoning. The first found unavailable-session API, receipt context,
opening integrity, error attribution, indexing, and threshold-boundary gaps. The
second confirmed those corrections and found the temporal rule that a missing
future scheduled session must not suppress an earlier target or stop, plus
entry-snapshot, leg-identity, unresolved-context, lazy-scan, and cache gaps.
Each behavioral finding received a regression and narrow correction. A final
high-reasoning pass added canonical ATM, held-contract expiry, and runtime-type
checks. Four narrow `medium` reviews then hardened the error-receipt fallback
against unknown contracts, sparse arrays, and extra fills. The last pass
confirmed that expiry evidence requires exactly four original fills, four
canonical resolutions, and one common expiry. The reviewed implementation
landed as
[`5058342`](https://github.com/vibhav005/backtest-trace/commit/50583421373cdc624271444bf9092a8f537a460a).
[PR #23](https://github.com/vibhav005/backtest-trace/pull/23) passed its
[pinned-runtime CI](https://github.com/vibhav005/backtest-trace/actions/runs/46843939839)
before merging as
[`58237b8`](https://github.com/vibhav005/backtest-trace/commit/58237b813a10763618c921f0db460eabb17db702).
The review checkpoint is complete and verified on pinned CI. Details are in the
[exit session](sessions/2026-12-01-condor-exit.md).

## Equity EMA review checkpoint

Issue #7 received a read-only Codex CLI review using `gpt-6.2-astra` at `high`
reasoning. It found two P1 correctness defects, five P2 audit/coverage defects,
and three P3 boundary defects. New regressions reproduce equivalent canonical
timestamp spellings, decimal-price EMA equality, opaque order-ID collisions,
skipped-open evidence, direct-fill timing, varying SMA seeds, null requests,
canonical symbol identity, low-price fixtures, and finite-indicator handling.
All findings were corrected before merge; exact details are in the [equity EMA
session](sessions/2026-12-02-equity-ema.md).
The second high-reasoning review cleared the original findings and identified
one P2 numerical-integrity defect: binary floating-point recurrence could make
mathematically equal EMA values differ and fabricate a bearish exit. A focused
regression reproduces that sequence, and the engine now uses documented
fixed-point indicator state. Additional bounded-review attempts inspected the
tree but the Windows CLI detached without returning a verdict, so they are not
claimed as clean reviews. [PR #25](https://github.com/vibhav005/backtest-trace/pull/25)
and its merge commit both passed pinned CI; the durable implementation and
automation evidence are complete despite that explicitly retained review gap.

## Local import and worker review checkpoint

Issue #8 received an attempted read-only Codex CLI review using
`gpt-6.2-astra` at `high` reasoning. The Windows process detached after its
inventory and did not inspect the new untracked implementation or return a
verdict, so it is not represented as a completed independent review. The
subsequent direct boundary audit found five reproducible API, progress, input,
and receipt gaps. Each received a failing assertion and narrow correction; an
additional runtime test verifies the real message-event bridge. Three GitHub
`@codex review` requests, including one after repository enablement, also
received no response and are not claimed as reviews. PR and main CI passed on
the pinned runtime; the missing independent verdict remains an explicit review
limitation. Details are in the [local import and worker session](sessions/2026-12-03-local-import-worker.md).

## Local history and audit review checkpoint

Issue #9 received a read-only Codex CLI review using `gpt-6.2-astra` at `high`
reasoning. It found four P1 receipt-integrity gaps, six P2 validation,
portability, IndexedDB, privacy, and documentation gaps, plus two P3 evidence
gaps. Each reproducible behavior received a regression or stronger assertion.
The corrected boundary now binds settings and duplicate fields to the strategy
receipt, validates fills through the domain ledger, reconciles realized P&L,
checks the complete coverage report, rejects undeclared raw data and
nonportable values, and handles blocked database upgrades without abandoning a
later connection. At that checkpoint, a clean re-review verdict and
pinned-runtime CI remained pending. The first verification review found three
P1 and six P2 follow-ups:
undeclared nested input, repeated equity fills, incomplete Condor baskets,
strategy field types, failure-setting provenance, nullable unresolved series,
coverage derivation and diagnostics, and a zero-fill equity fixture. Each was
corrected with executable coverage; a final clean verdict remains pending.
The third high-reasoning review found three P1, nine P2, and one P3 follow-up.
The resulting boundary rejects undeclared nested receipt data, swapped equity
fills, missing signal ownership, duplicate Condor exits, inconsistent entry and
exit cash, unbound modeled costs, impossible coverage counts, incomplete session
or lifecycle evidence, and invalid opened thresholds while preserving blocked
runs whose blank thresholds caused the block. The worker now projects only its
four declared settings and coverage is checked against validator-derived
diagnostics. At that checkpoint, the full corrected local gate passed while a
clean re-review and pinned CI remained pending.
A fourth high-reasoning review found four P1 and six P2 findings: equivalent
timestamp and normalized-diagnostic false rejections, incomplete signal and
basket validation, selected-leg attribution, unresolved credit, closed-series
attribution, DTE arithmetic, no-trade evidence, and a quadratic signal lookup.
Each received a regression or structural assertion. The corrected focused and
full local gates pass. [PR #29](https://github.com/vibhav005/backtest-trace/pull/29)
and the unchanged rerun of its merge commit passed pinned-runtime CI. No clean
independent verdict is claimed.

## Investigation desk review checkpoint

Issue #10 received two read-only Codex CLI reviews using `gpt-6.2-astra` at
`high` reasoning. The first found seven P1, ten P2, and one P3 issue across
explicit inputs, request and import races, dataset provenance, stale receipts,
selected-stream coverage, explainability, history controls, UI-thread work, and
evidence. The second found three P1, eleven P2, and one P3 follow-up across
BigInt skip rendering, atomic basket coverage, interrupted imports, separate
weekly/monthly drafts, exit semantics, strike evidence, diagnostics, reopened
receipts, storage errors, synchronous worker failures, and evidence counts.
Each reproducible correctness issue received a focused test or narrow
structural correction. Receipt construction now runs in a dedicated worker.
The fresh full local gate passes; no clean later review or pinned-CI verdict is
claimed.

A third high-reasoning review found two P1 and nine P2 follow-ups: entry-ready
four-leg coverage, import-worker failure state, single-expiry scope,
summarization cancellation, equity-specific coverage, diagnostic wording,
confirmed-closed expiry validation, repeated quote scans, reopened open-position
context, missing-strike evidence, and the absent real-browser journey. The
corrections use the engine's exact entry selection for coverage, keep failed
imports blocked, disclose single-expiry scope, preserve truthful result states,
and add a dependency-free headless-Chrome import-to-export test. The corrected
full local gate passes; no clean later verdict or pinned-CI result is claimed.

A fourth high-reasoning review found one P1 stale receipt-worker callback and
seven P2 coverage, history, import-retry, browser provisioning, and export-test
gaps. Receipt callbacks are now accepted only from the active worker;
entry-readiness runs in its own stale-safe worker; equity coverage requires 51
matching bars; rejected imports identify retained coverage; reopened records
render their validated decision evidence; file selection resets for same-file
retry; and CI runs an explicit Chrome gate after verifying its runtime, then
validates the downloaded package's run identity and eight-fill ledger. No clean
later verdict is claimed. [PR #31](https://github.com/vibhav005/backtest-trace/pull/31) and
its merge commit both passed pinned CI; the issue is closed as completed.

## Release-quality review checkpoint

Issue #11 received a high-reasoning Codex CLI review. Its actionable findings
strengthened tracked-only Markdown resolution, credential checks, bundled licence
notices, source-map rejection, accessibility signals, keyboard activation,
responsive states, unresolved held-position evidence, quantity scaling, and
release documentation. On 2026-12-05, the owner approved MIT licensing, the
sponsor approved the v1 multi-expiry deferral, and the owner confirmed both hand
ledgers. A separate security review inspected the tree but exhausted
the external Codex allowance before returning a verdict; it is recorded as an
incomplete attempt. Direct follow-up disabled unused Vite public copying and added
tracked-content secret detection. No clean independent verdict is claimed. See the
[release-quality session](sessions/2026-12-05-release-quality.md).
