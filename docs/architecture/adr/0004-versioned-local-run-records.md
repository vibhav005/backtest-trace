# ADR 0004 · Versioned Local Run Records and Audit Packages

**Status** Accepted and implemented for the storage boundary. Product controls
that invoke save, reopen, delete, and export remain part of the UI slice.

## Context

A replay result must remain explainable after the worker finishes. Browser
storage is origin-specific and can disappear, while JSON cannot directly encode
the engine's exact `bigint` money values.

## Decision

Saving is opt-in. The application writes nothing until a caller explicitly
passes a complete run record to the history repository. Record version 1 keeps
the dataset ID and digest, provenance, coverage report, strategy configuration
and version, engine version, completion state, events, fills, fees, summary, and
the strategy receipt. Raw imported bars and quotes are not copied into history.

IndexedDB database version 1 contains a `run-records` object store keyed by
`runId`. Stored values are validated when saved and reopened. Unknown record
versions and malformed values produce distinct, typed errors rather than being
silently skipped.

Portable packages use `backtest-trace/audit-package@1`. Object keys are sorted
before export and exact integers use a tagged decimal-string form such as
`{"$bigint":"16000"}`. Import validates the envelope, restores exact integers,
and rechecks the record and ledger summary.

## Consequences

- Identical records export to identical bytes.
- Browser history is private to the current profile and origin; export is the
  portable copy.
- Deleting or clearing history is explicit and local.
- A package records the caller-supplied dataset digest and the assumptions
  associated with a receipt; it does not authenticate that digest or embed the
  source market dataset. Independent source verification remains external.
- Future schema changes require a new record or package version and an explicit
  migration path.
