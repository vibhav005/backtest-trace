# ADR 0001 · Browser-First Local Data

**Status** Accepted design decision. Implementation planned.

## Context

The public project needs a repeatable demo. A trader should also be able to evaluate local research data without sharing it with the demo operator.

## Decision

Build a static browser application. Bundle synthetic fixtures and make CSV or JSON imports explicit user actions. Parse and validate market data locally, then send normalized inputs to the replay worker. Keep private datasets and optional run history on the device. The user can export a versioned audit bundle. [Web Workers API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API) · [IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)

## Consequences

- A visitor can run the public demo without credentials.
- Private import and export are separate from the public fixture set. Data obtained under a provider agreement follows that agreement. [NSE data usage policy](https://www.nseindia.com/market-data/nse-data-policy)
- Local history depends on the browser profile and origin. Export is the portable copy.
