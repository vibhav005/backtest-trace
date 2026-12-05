# Release Test Matrix

**Status** Executable release-candidate gate

**Last reviewed** 2026-12-04

| Quality claim | Command or permanent proof |
| --- | --- |
| Unit behavior | `pnpm test`; focused tests live beside domain, import, storage, worker, and UI modules. |
| Golden arithmetic | `pnpm test:golden`; the eight-fill Condor oracle and EMA round trip reconcile exact gross, fees, and net P&L. |
| Generated properties | `pnpm test:property`; 500 money cases, 150 fill cases across five slippage levels, and 40 row permutations use fixed seeds. |
| Integration | `pnpm test:integration`; worker validation/replay, audit export/import, and the adversarial missing-leg run cross module boundaries. |
| Missing data | `tests/release-integration.test.ts` removes one scheduled-exit quote and requires a deterministic unresolved four-leg receipt. |
| Browser journey | `pnpm test:browser`; installed headless Chrome imports, runs, reconciles, saves, reopens, and downloads an audit package. The Node host then validates that download; the UI does not import audit packages. |
| Accessibility signals | The Chrome journey checks control names, one logical heading sequence, keyboard focus movement and visibility, reduced-motion emulation, and 390 px overflow. These signals are not accessibility certification. |
| Performance | Existing read-count regressions prevent full calendar/quote rescans; `pnpm check:bundle` limits each JavaScript asset to 350 KiB and total static output to 500 KiB. |
| Static correctness | `pnpm lint`, `pnpm typecheck`, and `pnpm build`. |
| Documentation | `pnpm check:docs` resolves local Markdown targets and headings. |
| Privacy | `pnpm check:privacy` rejects tracked private-data paths, environment files, package credentials, certificates, and private keys. |
| Dependencies | `pnpm check:licenses` checks installed package-manifest licences. The separate [dependency notice review](../architecture/dependency-notices.md) covers bundled notices and obligations. |

`pnpm check` runs the full local sequence. CI repeats every category on pinned
Node 26.13.1 and verifies the installed Chrome runtime before the browser test.

## Hand-reconciliation worksheet

- Condor: ₹30.00 opening credit minus ₹8.00 exit debit is ₹22.00 gross profit.
  Eight ₹20 orders cost ₹160, producing **-₹138 net P&L**.
- Equity: ten shares lose ₹20 each, producing -₹200 gross P&L. Two ₹20 orders
  cost ₹40, producing **-₹240 net P&L**.

The executable oracles prove these values mechanically. The project owner
confirmed both calculations by hand on 2026-12-05.

[Test strategy](test-strategy.md) · [Known limitations](../release/known-limitations.md)
