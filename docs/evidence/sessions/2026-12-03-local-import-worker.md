---
date: 2026-12-03
last_reviewed: 2026-12-03
stages: [Build, Test, Review, Document]
status: Merged and verified on pinned CI; independent review verdict unavailable
---

# Local Import and Worker Session

## Scope

[Issue #8](https://github.com/vibhav005/backtest-trace/issues/8) connects the
canonical validator and both strategy engines to a browser-local execution
boundary. It adds no server, broker login, purchased data, persistence, import
screen, chart, CSV adapter, or redistributed exchange fixture.

## Implemented contract

- Accept only `backtest-trace/canonical-json@1`, parse locally, and delegate
  structural behavior to the existing canonical validator.
- Return normalized data with deterministic coverage counts, provenance kind,
  and diagnostics; return stable failures without echoing malformed file text.
- Revalidate before replay and emit typed `progress`, `success`, or `failure`
  messages. Coverage is emitted in a `validated` message before `replaying`.
- Dispatch the existing long-only EMA and complete Iron Condor entry/exit
  engines without copying their business rules into the worker.
- Create native module workers through a Vite-compatible local runtime URL.
- Ship fresh project-owned synthetic demonstrations for both strategies and
  make no network request from import or replay.

## Red-green checkpoint

The first focused run failed all three suites because `local-import.ts`,
`demo.ts`, and `protocol.ts` did not exist. The initial implementation made 11
of 12 tests pass; the remaining assertion was corrected to retain both valid
canonical issues instead of assuming only one. A separate worker-factory test
then failed before `client.ts` existed and passed after the native module-worker
seam was added. The focused suite now passes 13 tests across four files.

The first full `pnpm check` stopped at Biome because the client test shadowed the
global `constructor` name. Renaming that probe made the first fresh full gate
pass lint, strict TypeScript, 13 test files with 157 tests, and the production
build.

## Review checkpoint

A read-only high-reasoning Codex CLI review was attempted, but the Windows CLI
detached after inventorying the tree and before inspecting the new untracked
modules or returning a verdict. It is not counted as a completed review. A
direct boundary audit then identified five gaps: misleading validation progress
after parse failure, a throwing malformed direct import call, silent fallback
for unknown demo IDs, invalid expiry reaching an internal-error response, and
missing DTE resolutions in the Condor receipt. Five failing assertions reproduced
those gaps, and a separate runtime-bridge test exercised actual message wiring.

After the narrow corrections, the focused suite passes 18 tests across five
files. A fresh `pnpm check` passes lint, strict TypeScript, 14 test files with
162 tests, and the production build. Local Node 25.2.1 differs from required
Node 26.13.1, so PR CI remains authoritative.

## GitHub review and durable outcome

Three manual `@codex review` requests were posted on PR #27, including a fresh
request after Code Review was enabled for the repository. The
[first](https://github.com/vibhav005/backtest-trace/pull/27#issuecomment-7376384114),
[second](https://github.com/vibhav005/backtest-trace/pull/27#issuecomment-7376480368),
and [post-enable request](https://github.com/vibhav005/backtest-trace/pull/27#issuecomment-7376562497)
received no bot reaction, comment, inline finding, or submitted review. They are
evidence of an attempted capability, not an independent verdict.

The implementation landed as
[`c2c8406`](https://github.com/vibhav005/backtest-trace/commit/c2c840654207cb217589b7622ea2affc1ecd09b5).
[PR #27](https://github.com/vibhav005/backtest-trace/pull/27) passed its
[pinned-runtime CI](https://github.com/vibhav005/backtest-trace/actions/runs/47093670317)
before merging as
[`64db49b`](https://github.com/vibhav005/backtest-trace/commit/64db49b2d7c526354cea08ef18915123c6b4d79c),
which closed [Issue #8](https://github.com/vibhav005/backtest-trace/issues/8).
The merge commit's
[main-branch CI](https://github.com/vibhav005/backtest-trace/actions/runs/47095552865)
also passed the full gate on pinned Node 26.13.1.

## Current limitations

- Import UI and drag/drop are Issue #10 work; this slice exposes typed modules.
- CSV adaptation, content-digest recomputation, cancellation, persistence, and
  audit export are not implemented here.
- Worker tasks are synchronous once dispatched; progress messages mark stable
  phases but do not claim percentage completion.
- Public demonstrations are synthetic and make no performance claim.

## Artifacts

- [versioned local import](../../../src/import/local-import.ts)
- [synthetic demo registry](../../../src/fixtures/demo.ts)
- [typed worker protocol](../../../src/worker/protocol.ts)
- [browser worker factory](../../../src/worker/client.ts)
- [worker runtime](../../../src/worker/runtime.ts)
