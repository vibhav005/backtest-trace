---
status: In progress
last_reviewed: 2026-11-28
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
engine. Those local results remain provisional. For commit
[`4607abc`](https://github.com/vibhav005/backtest-trace/commit/4607abcc4ce8ecff4622b4f9026dfc9b6d87f0ba),
the pinned Node 26.13.1 [CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46159085459)
passed install, lint, type checking, one smoke test, and the production build.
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

**Gate status:** In progress; not passed.
