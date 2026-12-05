---
status: In progress
last_reviewed: 2026-12-04
---

# 04 — Test

[Evidence index](index.md)

The scaffold has one identity smoke test. On 2026-11-28, `pnpm lint`,
`pnpm typecheck`, `pnpm test`, and `pnpm build` passed locally after an invalid
ARIA label and a sandbox-incompatible Vitest fork pool were corrected. The test
run covered one file and one test; it does not exercise trading behavior.
A later fresh `pnpm check` passed the same four gates in sequence after test
discovery was expanded for future TypeScript and TSX suites under `src/` and
`tests/`.

The host used Node 25.2.1, which violates the repository's pinned Node 26.13.1
engine. Those local results remain provisional. For corrected commit
[`b54a56d`](https://github.com/vibhav005/backtest-trace/commit/b54a56d9f22215e28b4072c1038919c565c75b74),
the pinned Node 26.13.1 [CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46161276896)
passed install, lint, type checking, one smoke test, and the production build.
A later security review exposed an untested development-server boundary. A new
test first failed because no deny list existed, then passed after private import
paths and Vite's sensitive-file defaults were configured explicitly.
After all full-review corrections, a fresh local `pnpm check` passed two test
files and three tests plus lint, type checking, and the production build. A manual
development-server probe returned `200` for the application and `403` for
temporary files under both `data/private/` and `data/imported/`; those temporary
files were then removed.
Correction commit
[`43a5015`](https://github.com/vibhav005/backtest-trace/commit/43a50159fda69ac6c494eb1e1b0f8a78301736da)
then passed its pinned Node 26.13.1 [CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46174313891)
with two test files and three tests. Final review found that the denied private
paths also needed watcher exclusions and that the runtime test needed an
isolated Vite dependency cache. The watcher assertion failed first, then the
focused two-test file passed after both corrections. The first full check caught
one formatter mismatch in the cleanup expression; after correction, a fresh
local `pnpm check` passed two files and three tests plus lint, type checking, and
the production build. A post-test audit then found that Vite's dependency
optimizer could recreate the temporary cache after shutdown. Dependency
discovery was disabled for this test server, shutdown was sequenced before
cleanup, three consecutive focused runs left no cache, and the final full check
plus cleanup audit passed. At that checkpoint, pinned-runtime CI remained
required. That correction became
[`7cf32dd`](https://github.com/vibhav005/backtest-trace/commit/7cf32ddbbd3c430c69e240a01c3b0a38ab592adf),
whose pinned Node 26.13.1 [CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46175423036)
passed. Its targeted review exposed a case-sensitive watcher edge. A new
mixed-case matcher assertion failed first; after correction, the runtime test
proved that mixed-case private and imported files were denied and absent from
watcher events while a public control file was observed. The first two full
checks caught formatting and type errors in the new test; after correction, a
fresh local `pnpm check` passed two files and three tests plus lint, type
checking, build, and the post-run cleanup audit. At that checkpoint, the
follow-up still needed to pass the PR's pinned-runtime check. It became
[`9a17c1a`](https://github.com/vibhav005/backtest-trace/commit/9a17c1a1bd8e6ee72a90d837f0fbf8d0abd870e3),
whose pinned Node 26.13.1 [CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46176249918)
passed. Its targeted review found that the test did not wait for watcher
readiness, used a fixed event delay, and left mixed-case roots on Linux. The
final test-only follow-up now waits for Vite's ready state, asserts the public
and excluded directories through `getWatched()`, and deletes one disposable
fixture root with Windows retry handling. Three focused runs and a fresh local
`pnpm check` passed two files and three tests plus lint, type checking, build,
and cleanup audits. That correction became
[`378e6b0`](https://github.com/vibhav005/backtest-trace/commit/378e6b0268361c0c773c30559c9269a093a63a1f),
whose pinned Node 26.13.1 [CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46177013235)
passed. Its targeted review found that an early watched-directory shortcut could
still snapshot a partial scan. The final test-only follow-up attaches the
`ready` listener before checking pinned Chokidar's `_readyEmitted` state and
removes that shortcut. Three focused runs and a fresh `pnpm check` passed with
empty cleanup audits. The correction landed in
[`b44f089`](https://github.com/vibhav005/backtest-trace/commit/b44f0898eb829f75942bd182405271bd7f608df4),
whose pinned Node 26.13.1 [pull-request CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46177795545)
passed. [PR #13](https://github.com/vibhav005/backtest-trace/pull/13) then merged
as [`0cc4273`](https://github.com/vibhav005/backtest-trace/commit/0cc4273e97689e41b0febca1878d9d7af0e1decb),
and its [main-branch CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46177867947)
passed the same pinned-runtime gate.

On 2026-11-30, issue #2 began with a validator stub and 29 synthetic tests. The
focused red run failed all 29; after the dependency-free implementation, all 29
passed. A contradictory closure/session case then failed one of 30 tests before
the narrow calendar fix made all 30 pass. An early local `pnpm check` checkpoint
passed lint, strict type checking, three test files and 33 tests, and the
production build.

Review-driven tests then expanded the focused suite to 38 tests; six failed
before the first correction and all 38 passed afterward. The repository then
passed 41 tests. A second review added three cases for closed-session expiries,
nonfatal internal bar gaps, and declared-but-malformed parent references. All
three first failed in a 41-test focused run, then all 41 passed after correction.
The first corrected full check stopped at one formatter difference before type
checking. After that mechanical correction, a fresh `pnpm check` passed lint,
strict type checking, three test files with 44 tests, and the production build.
After the final review corrections, the focused validator suite passed 43 tests
and a fresh repository `pnpm check` passed all four gates with three test files
and 46 tests.
These local results used Node 25.2.1. The implementation commit's
[pull-request CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46370583547)
and the merge commit's
[main-branch CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46375344167)
both passed the full gate on pinned Node 26.13.1. See the
[canonical-data session](sessions/2026-11-30-canonical-data.md).

Issue #3 began with a deliberate resolver stub: all seven initial calendar/DTE
tests failed. Input-boundary cases were added before implementation, and the
focused suite then passed one file and 11 tests. The first full check stopped on
formatting before type checking; after the mechanical correction, `pnpm check`
passed lint, strict TypeScript, four test files with 57 tests, and the production
build. This used local Node 25.2.1, so review and pinned-runtime CI were still
pending at that checkpoint.
See the [calendar/DTE session](sessions/2026-11-30-calendar-dte.md).

The first independent review added closed-expiry, successful-roll semantics,
representable-target, and explicit-expiry-oracle regressions. Six assertions
failed before correction. The corrected focused suite passed 13 tests, and a
fresh full check passed four test files with 59 tests plus lint, strict
TypeScript, and the production build. Pinned-runtime CI was still pending at
that checkpoint.

The corrected review added one performance regression that first failed on a
full-calendar scan. Binary-search lookup made the focused suite pass 14 tests;
the explicit weekend-expiry fixture correction required no behavior change. The
first full check stopped at formatting, then the corrected `pnpm check` passed
four test files with 60 tests, lint, strict TypeScript, and the production build.

The final audit replaced two unsuccessful standalone-runner probes with a
permanent oracle contract test. The Issue #3 suites passed two files and 15
tests, and the final full gate passed five files with 61 tests plus lint, strict
TypeScript, and the production build. The implementation's
[pull-request CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46394800776)
and the merge commit's
[main-branch CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46395772350)
both passed the full gate on pinned Node 26.13.1.

Issue #4 began with deliberate money and execution stubs; all 14 initial tests
failed. The first implementation made all 14 pass. A new two-buy/two-sell basket
invariant then failed one of 16 tests before correction. The first local full
gate passed six files and 77 tests after Biome-only import and layout fixes.

Independent review produced four behavioral regressions. The focused suite then
failed five of 17 tests against off-tick quote acceptance, unbound exit baskets,
tampered negative ledger quantities, locale-dependent position ordering, and the
new close API stub. After narrow corrections, all 17 passed. A fresh `pnpm check`
passed lint, strict TypeScript, six files with 78 tests, and the production build.
The host used Node 25.2.1, so pinned Node 26.13.1 CI is still required. See the
[money/execution session](sessions/2026-11-30-money-execution.md).

The third review added two failing regressions for host-dependent offset-free
timestamps and a forged, unsynchronized held basket. After correction, the
focused suite passed 18 tests and the true final `pnpm check` passed lint, strict
TypeScript, six files with 79 tests, and the production build.

The fourth review added two failing regressions for an impossible held fill and
equivalent timestamp spellings. Held option fills are now recomputed from their
recorded inputs, while synchronization compares exact instants. The focused
suite passed 19 tests and a fresh full gate passed six files with 80 tests.

The fifth review added three failing regressions for round-trip cost inheritance,
mixed opening-leg settings, and unmodelable ledger prices. Basket executions now
record one effective configuration and every ledger fill is model-verified. The
focused suite passed 20 tests and a full gate passed six files with 81
tests plus lint, strict TypeScript, and build.

The bounded sixth review added one new focused case plus ledger assertions for
unknown runtime sides and phases, retained direct prices, recorded slippage, and
unknown fill kinds. Two of 21 focused tests failed before correction. The
focused suite then passed 21 tests, and the final `pnpm check` passed lint,
strict TypeScript, six files with 82 tests, and the production build.
The implementation's
[pull-request CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46448630107)
and the merge commit's
[main-branch CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46448805583)
both passed the full gate on pinned Node 26.13.1.

See the [scaffold session](sessions/2026-11-28-scaffold.md) for the exact scope.
The [test strategy](../qa/test-strategy.md) remains intended coverage, not
achieved strategy coverage.

Issue #5 began with a deliberate entry-selector stub. All 13 focused tests
failed before implementation. The first narrow implementation made them pass;
an exact expiry/series isolation case and resolved-session integration case then
raised the focused suite to 15 tests. The original synthetic oracle covers a
complete basket, missing quote continuation, non-positive credit, ATM tie,
invalid settings, mixed lot sizes, unusable quotes, exact-leg refusal, close-time
exclusion, and overlap prevention. The first high-reasoning review added seven
failing focused cases for
calendar-resolution forgery, quote-key collision, runtime input coercion,
canonical-fixture validity, affected-leg evidence, and discriminating cohort
isolation. After narrow corrections, the focused suite passed 20 tests and a
fresh full gate passed seven files with 102 tests plus lint, strict TypeScript,
and build.

The second review added a failing quote-index reuse regression and strengthened
four boundary cases for a plausible forged roll, the 09:45 lower cutoff, ATM
tie ordering, and a canonically valid missing contract. The focused suite passed
22 tests, and the fresh full gate passed seven files with 104 tests plus lint,
strict TypeScript, and build.
The final bounded audit added no correction and independently confirmed all 22
focused tests plus two distinct expiry searches sharing one quote-index build.
The implementation's
[pull-request CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46609307906)
and the merge commit's
[main-branch CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46609489556)
both passed the full gate on pinned Node 26.13.1.

## Proof required

- fresh CI and local output for unit, golden, property, browser, accessibility,
  type, build, and documentation checks;
- hand review of the golden four-leg ledger and EMA oracle;
- evidence that missing data, closure resolution, synchronized snapshots,
  malformed input, and next-bar fills follow the PRD;
- deterministic rerun and export/import checks; and
- a record of failures found, fixes made, and remaining limitations.

Test results must identify the exact commit and environment. No result may rely on
private or redistributed market data.

**Gate status:** In progress; foundation through local import and worker execution
passed locally and on pinned CI; later product and release coverage remains pending.

Issue #6 began with six focused failures against a deliberate exit stub. The
suite now covers target, stop, tied and scheduled exits, exact and fractional
threshold boundaries, eight-fill reconciliation, missing legs, unresolved and
unavailable calendars, stale resolutions, held-receipt tampering, rolled dates,
strict close, and earlier price exits despite later calendar gaps. The corrected
focused suite passes 21 tests. The final `pnpm check` passed eight test files
with 125 tests plus lint, strict TypeScript, and build. The implementation's
[pull-request CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46843939839)
and merge commit's
[main-branch CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46844908130)
both passed the full gate on pinned Node 26.13.1. Details are in the [exit
session](sessions/2026-12-01-condor-exit.md).

Issue #7 began with six focused failures against a deliberate equity-engine
stub. The first implementation made those acceptance scenarios pass; boundary
coverage and review regressions then raised the focused suite to 19 tests. The oracle proves SMA
seeding, strict crosses, no short sale, exact daily and intraday next-open fills,
missing entry and exit opens, allocation boundaries, terminal positions,
fill-before-close access, malformed settings, canonical validity, and shuffled
input determinism. It also proves that mathematically equal post-seed EMA values
cannot fabricate a crossover through floating-point rounding. The corrected
local `pnpm check` passed nine test files with 144 tests plus lint, strict
TypeScript, and build. [PR #25 CI](https://github.com/vibhav005/backtest-trace/actions/runs/47041068273)
and the merge commit's
[main-branch CI](https://github.com/vibhav005/backtest-trace/actions/runs/47076309840)
both passed the same full gate on pinned Node 26.13.1. Details are in the
[equity EMA session](sessions/2026-12-02-equity-ema.md).

Issue #8 started with three focused suites failing because the local import,
demo registry, and worker protocol modules did not exist. A fourth worker-client
test also failed before the native module-worker factory was added. Boundary
audit regressions raised the focused suite to 18 tests covering deterministic normalization and coverage,
stable parse/validation failures, fresh synthetic demos, both strategy replays,
truthful message ordering, malformed direct calls and envelopes, valid expiry
settings, retained DTE sessions, runtime construction and wiring, identical reruns,
and the absence of network calls. Details are in the [local import and worker
session](sessions/2026-12-03-local-import-worker.md).
The first full gate exposed and corrected one lint-only shadowed-name issue. A
fresh final `pnpm check` passed 14 test files with 162 tests plus Biome, strict
TypeScript, and the production build. [PR #27 CI](https://github.com/vibhav005/backtest-trace/actions/runs/47093670317)
and the merge commit's
[main-branch CI](https://github.com/vibhav005/backtest-trace/actions/runs/47095552865)
both passed the same full gate on pinned Node 26.13.1.

Issue #9 began with four focused suites failing because the storage modules did
not exist. The implemented suites cover versioned receipts, identity mismatch,
full fee retention, explicit saves, deterministic ordering, deletion, database
schema creation, corrupt/unsupported values, exact-integer export/import, and an
independently reconciled synthetic Condor ledger. Review regressions also cover
nested-data privacy, exact fill and signal ownership, trade chronology,
four-leg reversal, separate basket cash, modeled costs, settings projection,
coverage counts, sessions, and completion reasons. A fresh local `pnpm check`
passed 18 files with 196 tests plus lint, strict TypeScript, and build on Node
25.2.1. [PR #29 CI](https://github.com/vibhav005/backtest-trace/actions/runs/47268097641)
passed the same full gate on pinned Node 26.13.1. The merge commit's
[main run](https://github.com/vibhav005/backtest-trace/actions/runs/47268195047)
first failed the pre-existing Vite watcher assertion while every Issue #9 test
passed; its unchanged failed-job rerun passed all 196 tests and the full gate.

Issue #10 began with a focused module-resolution failure before the
investigation state contract existed. Ten focused UI contract tests now cover setup
validation, exact-money formatting, semantic landmarks and run states, a real
synthetic Condor timeline and ledger, equity signals, and the no-trade
alternative, stale-response identity, atomic selected-stream coverage, and
BigInt-bearing missing-leg evidence. A dependency-free real-Chrome test also
imports the synthetic canonical file, runs the native worker, inspects the
receipt, saves and reopens it through IndexedDB, and downloads its audit JSON.
A fresh local `pnpm check` passed 19 files with 206 tests plus Biome, strict
TypeScript, and the production build on Node 25.2.1; the separate required
`pnpm test:browser` gate passed one real-Chrome journey. Installed
headless Chrome rendered the real Vite app at desktop and 390-CSS-pixel widths;
the narrow pass found and drove correction of horizontal overflow.
[PR #31 CI](https://github.com/vibhav005/backtest-trace/actions/runs/47278870794)
and the merge commit's
[main-branch CI](https://github.com/vibhav005/backtest-trace/actions/runs/47279512955)
both passed on pinned Node 26.13.1, including the explicit Chrome journey.

Issue #11 expands the local release gate with fixed-seed properties, an
adversarial unresolved-position integration, release-script regressions, and a
stronger real-Chrome journey. On local Node 25.2.1, the current tree passed 21
files with 210 default tests, 5 release-script tests, one Chrome journey, type,
documentation, privacy, dependency-manifest licence, production-build, and
bundle/source-map checks. The exact provisional results and red-green privacy
record are in the [release-quality session](sessions/2026-12-05-release-quality.md).
The owner confirmed both hand ledgers. The implementation's
[PR CI](https://github.com/vibhav005/backtest-trace/actions/runs/47503150373)
and the merge commit's
[main CI](https://github.com/vibhav005/backtest-trace/actions/runs/47503270892)
passed the complete pinned-runtime gate, including all 210 default tests, 5
release-script tests, the Chrome journey, and every release check.
