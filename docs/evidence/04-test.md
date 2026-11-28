---
status: In progress
last_reviewed: 2026-11-29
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
See the [scaffold session](sessions/2026-11-28-scaffold.md) for the exact scope.
The [test strategy](../qa/test-strategy.md) remains intended coverage, not
achieved strategy coverage.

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

**Gate status:** In progress; the foundation test checkpoint is complete and
strategy coverage has not started.
