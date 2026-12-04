# 2026-12-04 · Investigation Desk

## Scope

[Issue #10](https://github.com/vibhav005/backtest-trace/issues/10) turns the
existing local engines and storage boundaries into one investigation-focused
browser journey. Weekly options, monthly options, and long-only equity remain
separate workspaces. The interface adds canonical-data import, setup validation,
data-quality context, worker progress, result states, decision timelines, exact
money reconciliation, a fill ledger, assumptions, explicit local save, and
portable audit export. It adds no market-data vendor, cloud account, telemetry,
or live trading.

## Validation before build

The sponsor reported that the intended trader approved the
[low-fidelity flow](../../design/low-fidelity-flow.md) on 2026-12-04 without a
requested label, step, or layout change. This is sponsor-reported validation,
not an independently observed usability study; a post-build trader walkthrough
remains required.

## Red-green sequence

The first focused test run failed at module resolution because the investigation
state and validation module did not exist. Ten focused contract tests now pin setup
validation, exact paise display, semantic first-render landmarks, explicit run
states, a complete Condor timeline and ledger, equity signal history, and the
no-trade alternative. A dependency-free headless-Chrome test imports a
project-owned synthetic canonical file, runs the native worker, inspects the
ledger and assumptions, saves and reopens the IndexedDB receipt, and verifies
the downloaded audit JSON.

## Local verification

On Node 25.2.1 with pnpm 11.5.0, `pnpm check` passed Biome, strict TypeScript,
19 test files with 206 tests, and the Vite production build. The separate
required `pnpm test:browser` gate passed its real-Chrome journey. The repository
requires Node 26.13.1 in CI, so this local run is provisional until the pull
request passes the pinned workflow.

A real Vite render was captured through installed headless Chrome at desktop
and a 390-CSS-pixel narrow viewport. The narrow pass exposed a fieldset
min-content overflow, which was corrected before retaining the responsive
capture. The interactive browser test separately proves local-file selection,
worker replay, persistence, reopen, and export; the screenshots remain visual
layout evidence rather than accessibility certification.

## Capability and model record

Codex's current configured model performed the approved-flow implementation,
test-first state contract, exact-money presentation, responsive browser check,
and evidence update. The exact model ID and reasoning setting were not exposed,
so neither is inferred. No dependency was added.

Four separate read-only Codex CLI reviews used `gpt-6.2-astra` at `high`
reasoning. The first found seven P1, ten P2, and one P3 issue across import and
worker races, stale receipts, selected-stream coverage, explainability, local
history, main-thread work, and evidence. The second found three P1, eleven P2,
and one P3 follow-up, including BigInt-bearing skip evidence, atomic option
coverage, interrupted imports, independent cohort drafts, reopened receipt
semantics, storage errors, and receipt-worker isolation. The findings received
focused tests or structural corrections. The third found two P1 and nine P2
follow-ups in entry-ready coverage, import failure, single-expiry scope,
cancellation, equity coverage, diagnostics, closed expiries, render cost,
reopened receipts, missing-strike evidence, and real-browser coverage. Those
findings also received narrow corrections or executable coverage. A later clean
verdict is not claimed. The fourth found one P1 and seven P2 follow-ups in
receipt-worker identity, UI-thread coverage work, EMA warm-up, rejected-import
labelling, reopened evidence, same-file retry, browser provisioning, and export
verification. The corrected boundary guards superseded receipts, performs
entry-readiness in a worker, restores saved decision evidence, and validates the
downloaded package in an explicit browser gate with a verified Chrome runtime.

## Known boundary

The automated browser evidence covers the critical synthetic Condor journey;
equivalent interactive equity and negative-path cases remain for the
release-quality issue. A post-build intended-trader walkthrough, commit,
pull-request CI, merge, and main-branch CI are also pending.
