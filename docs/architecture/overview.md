# Architecture

**Status** Approved design baseline. The application shell, canonical-data
boundary, deterministic engines, local JSON import, synthetic demos, replay
worker, investigation desk, local run-history controls, and audit export are implemented.

Backtest Trace is a browser-first research tool for replaying a mechanical NIFTY
50 Iron Condor and a separate equity EMA crossover strategy. A public demo uses
synthetic fixtures. A private run can import a dataset the user is permitted to
use.

```mermaid
flowchart LR
    A["Synthetic fixtures or local files"] --> B["Import and schema validation"]
    B --> C["Canonical dataset and coverage report"]
    C --> E["Deterministic replay worker"]
    D["Run settings and strategy version"] --> E
    E --> F["Event ledger and run summary"]
    F --> G["Charts, trade detail, and audit view"]
    F --> H["Local run history and export"]
```

| Boundary | Implemented responsibility |
| --- | --- |
| Import | Validate source provenance, contract metadata, calendar sessions, quote snapshots, and equity bars. Surface structural errors and coverage gaps before replay. |
| Engine | Process canonical inputs chronologically. Enforce the strategy contract, simulate fills, and record state transitions and money. The engine receives data and settings as arguments without fetching market data. |
| Worker | Keep import and replay responsive by moving expensive work off the UI thread. [Web Workers API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API) |
| Presentation | Keep weekly and monthly run drafts separate and show the equity strategy independently. Each modeled receipt links to input evidence, fill assumptions, costs, and exit reason. Automated multi-expiry cohort reporting is an approved post-v1 deferral. |
| Storage and export | Explicitly save user-selected, versioned receipts in IndexedDB. Deterministically export configuration, provenance, coverage, events, fills, fees, summary, and completion state without copying the raw dataset. [IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API) |

An audit trail records the dataset identifier, contract and calendar inputs, versioned strategy settings, engine version, fill and fee assumptions, and every skipped or unresolved event. Reports display source coverage and completion status alongside modeled results.

Month one centers on a repeatable synthetic replay and a documented local import contract. Real historical research depends on obtaining eligible data with the required coverage. Broker connectivity, live execution, and account synchronization are outside the design for this release.

The implemented [local import](../../src/import/local-import.ts) accepts only the
versioned canonical JSON v1 format and returns validation issues or a normalized
dataset with coverage counts. The [worker protocol](../../src/worker/protocol.ts)
revalidates every replay input, emits coverage before replay, and dispatches the
existing strategy engines. The [browser factory](../../src/worker/client.ts)
loads that protocol through a native module worker; none of these boundaries
fetch or upload data.

The [run-record builder](../../src/storage/run-record.ts) creates a complete,
versioned receipt from a validated dataset and worker result. The opt-in
[history repository](../../src/storage/history.ts) validates every save and
reopen; its native [IndexedDB adapter](../../src/storage/indexeddb.ts) owns the
browser-specific calls. [Audit export](../../src/storage/audit-package.ts)
sorts keys, preserves exact integers as tagged decimal strings, and rejects
invalid or unsupported packages.

## Decisions and contracts

- [Technology stack](technology-stack.md)
- [Implementation module map](module-map.md)
- [ADR 0001 · Browser-first local data](adr/0001-browser-first-local-data.md)
- [ADR 0002 · Synchronized option quotes](adr/0002-synchronized-option-quotes.md)
- [ADR 0003 · Deterministic execution and money](adr/0003-deterministic-execution-and-money.md)
- [ADR 0004 · Versioned local run records and audit packages](adr/0004-versioned-local-run-records.md)
- [Options strategy](../engine/options-strategy-contract.md)
- [Equity strategy](../engine/equity-strategy-contract.md)
- [Data contract](../engine/data-contract.md)
- [Costs and rounding](../engine/costs-and-rounding.md)
