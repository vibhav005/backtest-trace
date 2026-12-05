# ADR 0001 · Browser-First Local Data

**Status** Accepted. Canonical JSON import, synthetic demos, native worker
execution, file selection, opt-in local history controls, and audit export are implemented.

## Context

The public project needs a repeatable demo. A trader should also be able to evaluate local research data without sharing it with the demo operator.

## Decision

Build a static browser application. Bundle synthetic fixtures and make canonical
JSON import an explicit user action. Parse and validate market data locally,
then send normalized inputs to the replay worker. Keep private datasets and
optional run history on the device. The user can export a versioned audit
bundle. CSV remains outside v1. [Web Workers API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API) · [IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)

## Consequences

- A visitor can run the public demo without credentials.
- Private import and export are separate from the public fixture set. Data obtained under a provider agreement follows that agreement. [NSE data usage policy](https://www.nseindia.com/market-data/nse-data-policy)
- Local history depends on the browser profile and origin. Export is the portable copy.

## Implemented boundary

The browser-facing import format is `backtest-trace/canonical-json@1`. Selected
file text is parsed, validated, normalized, and replayed locally through a native
module worker. Typed messages report parsing, validation, normalized coverage,
replay progress, success, or generic failure without a network client. CSV
adapters remain a later slice. The public build exposes project-owned synthetic
demonstrations and accepts compatible user-selected canonical JSON locally.
The storage boundary saves only explicit versioned receipts, validates values
on reopen, and exports portable packages without copying the raw imported
dataset. See [ADR 0004](0004-versioned-local-run-records.md).
