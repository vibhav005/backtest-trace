# Setup and Release Runbook

**Status** Release-candidate operations guide

**Last reviewed** 2026-12-04

## Local setup

Install Node 26.13.1 and pnpm 11.5.0, then run:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open the printed loopback URL. For the first successful run, choose Weekly or
Equity, load its synthetic demo, enter the required settings, run, and inspect
the decision timeline and ledger. The bundled options fixture is weekly; Monthly
requires compatible imported data or demonstrates an honest skipped outcome.
Saving is optional. Export an audit package before clearing history or changing
browser profiles.

## Release verification

```bash
pnpm check
```

The command requires an installed Chrome. Set `CHROME_PATH` when it is outside a
detected standard location. A local run on an unpinned Node version is provisional;
the pull-request and `main` GitHub Actions runs are authoritative.

For a production-like local check:

```bash
pnpm build
pnpm preview
```

Smoke-test both synthetic playbooks, one save/reopen/export cycle, narrow-screen
layout, and the privacy boundary. Never use customer, broker, or licensed market
data in screenshots or committed artifacts.

## Recovery and rollback

The application has no backend migration. Roll back by deploying the previous
known-good static commit. Existing saved records are versioned and fail visibly
when unsupported; do not silently rewrite them. Audit exports are the recovery
format for user-selected receipts, not raw imported datasets.

[Module map](../architecture/module-map.md) · [Test matrix](../qa/release-test-matrix.md) · [Limitations](known-limitations.md)
