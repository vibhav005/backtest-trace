---
date: 2026-11-30
last_reviewed: 2026-11-30
stages: [Build, Test, Review, Document, Automate]
status: Merged checkpoint
---

# Canonical Market-Data Session

## Scope

[Issue #2](https://github.com/vibhav005/backtest-trace/issues/2) defines the
first behavior slice after the application foundation. The branch adds
framework-free canonical types, validation, deterministic normalization,
explicit calendar lookup, and one original synthetic fixture. It adds no
dependency, UI, worker, storage, vendor adapter, broker API, real market data,
strategy selection, fill, or P&L behavior.

## Contract decisions

- Schema version `1` carries provenance, inclusive calendar coverage, and an
  opaque non-blank content digest. Digest recomputation is deferred until a
  canonical hashing format is approved.
- Each source-derived record keeps a non-blank opaque `sourceRef` string.
- INR decimal strings allow at most two fractional digits, parse transiently to
  integer paise, and retain their accepted source spelling in normalized output.
- NSE timestamps require explicit `+05:30`. Calendar coverage classifies every
  included date as open or closed; absence outside coverage remains unknown.
- Shuffled valid rows are normalized with total ordering. Duplicate keys,
  contradictory sessions, invalid references, off-tick quotes, invalid OHLC,
  and overlapping bars fail with stable path-specific issue codes. Internal
  equity-bar gaps remain usable but emit deterministic diagnostics.

## Red-green evidence

The first focused command was:

```text
pnpm exec vitest run src/import/validate-dataset.test.ts
```

Against a deliberate validator stub, it failed one file and all 29 tests. After
implementing exact decimal parsing and canonical validation, the same command
passed one file and 29 tests. A later boundary test proved that a confirmed
closure carrying session timestamps was incorrectly accepted: the focused run
failed one of 30 tests. The narrow calendar correction then passed all 30.

The first lint run after green correctly rejected non-null assertions and two
format/import differences in the new tests. Those test-harness issues were
corrected without changing behavior. An early local `pnpm check` checkpoint
passed:

- Biome lint and formatting for 24 checked files;
- strict TypeScript;
- three test files and 33 tests; and
- the Vite production build.

A first independent high-reasoning review found eight gaps: conflicting
snapshots, post-expiry quotes, interval alignment, unbounded calendar-gap
reporting, lost input indices, separator-sensitive quote keys, cross-stream bar
ordering, and timestamp-precision documentation. New tests reproduced six gaps;
the other two already had executable coverage. After correction, the focused
suite passed 38 tests and the repository passed 41 tests.

A second high-reasoning review found three additional validator gaps and two
evidence/contract corrections. Three new tests first failed for a closed-session
expiry, a missing internal equity bar, and misleading unknown-parent errors;
after narrow corrections, the focused suite passed all 41 tests. The contract
now specifies the bar grid and nonfatal gap diagnostic. The first full check
after these changes stopped on one formatter difference before type checking;
after that mechanical correction, `pnpm check` passed lint, strict TypeScript,
three test files with 44 tests, and the production build.

A final high-reasoning review found two P2 coverage-report defects and one P3
evidence gap. Two new tests first failed because normal overnight boundaries
were reported as missing bars and malformed declared sessions cascaded into
unknown-date errors. The correction uses the supplied open-session sequence for
expected bars and retains declared classifications separately from usable
session bounds; the focused suite then passed 43 tests. This page now preserves
the review commands and individual resolutions. A fresh final `pnpm check`
passed lint, strict TypeScript, three test files with 46 tests, and the production
build on the same provisional Node 25.2.1 host.

## Formal review commands and resolutions

The completed reviews used this supported read-only command:

```text
codex review -c model=gpt-6.2-astra -c review_model=gpt-6.2-astra -c model_reasoning_effort=high --uncommitted
```

The first review's three P1 and five P2 findings were resolved as follows:

- conflicting same-instant snapshots and post-expiry quotes now fail;
- bar duration/grid validation, bounded calendar-gap reporting, and original
  input paths have executable coverage;
- quote keys no longer depend on separator concatenation;
- normalized bars sort chronologically across streams; and
- timestamp precision is documented and tested at milliseconds.

The second review's three P2 findings now reject confirmed-closure expiries,
return nonfatal internal-bar-gap diagnostics, and distinguish declared malformed
parents from absent references. Its two P3 findings added the bar-grid contract
and corrected the 33-test checkpoint versus the later 41-test verification.

The final review's two P2 findings now distinguish normal session boundaries
from missing open sessions and preserve declared dates whose session bounds are
malformed. Its P3 finding is resolved by this reproducible command and finding
record. An earlier custom-prompt plus `--uncommitted` invocation failed argument
validation and performed no analysis; a sandboxed rerun later failed local
runtime initialization before the same command succeeded with read-only access.

The local host was Node 25.2.1 rather than required Node 26.13.1, so its results
remained provisional. The implementation landed as
[`46becf0`](https://github.com/vibhav005/backtest-trace/commit/46becf0ad89c82de83df7d7e78e2cfe9d5a85548).
[PR #15](https://github.com/vibhav005/backtest-trace/pull/15) passed the pinned
[pull-request CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46370583547)
and merged as
[`5b6d774`](https://github.com/vibhav005/backtest-trace/commit/5b6d774ec9b992b9906e8b19be76ded9e4bb0b04).
The merge closed [issue #2](https://github.com/vibhav005/backtest-trace/issues/2),
and its [main-branch CI run](https://github.com/vibhav005/backtest-trace/actions/runs/46375344167)
passed the same pinned-runtime gate.

## Implemented artifacts

- `src/domain/market-data.ts` — canonical types, constants, and calendar lookup;
- `src/import/decimal.ts` — dependency-free exact INR and volume parsing;
- `src/import/validate-dataset.ts` — structural and cross-record validation,
  stable issues, and deterministic non-mutating normalization;
- `src/fixtures/canonical-market-data.ts` — project-owned synthetic input; and
- `src/import/validate-dataset.test.ts` — success, failure, ordering, calendar,
  contract, quote, session, and equity-bar behavior.
