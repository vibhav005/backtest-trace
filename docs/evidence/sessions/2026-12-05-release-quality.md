# Release-quality session

**Issue:** [#11 — Complete release-quality testing, review, and documentation](https://github.com/vibhav005/backtest-trace/issues/11)

**Status:** In progress; local gate and owner decisions complete, pinned CI pending

**Date:** 2026-12-04 to 2026-12-05

## Scope completed locally

- Added fixed-seed money, fill, and canonical-order properties; an adversarial
  missing-leg integration; and a real-Chrome import, replay, receipt, local-save,
  reopen, keyboard, accessibility-signal, reduced-motion, narrow-layout, and
  export journey.
- Added tracked documentation-link, credential/privacy, dependency-manifest
  licence, production-bundle, and source-map checks. Vite public-directory copying
  is disabled because the application has no public assets.
- Added the release runbook, module map, dependency notices, limitations, and
  executable test matrix. Documentation states that v1 currently runs one selected
  expiry and does not claim automated multi-expiry cohort reporting.

## Red-green and verification record

The new Vite privacy assertion first failed with `publicDir` undefined. Setting it
to `false` made both focused Vite tests pass. The first repository privacy scan
then rejected a complete synthetic private-key header inside its own test fixture;
the fixture now constructs the marker at runtime, and the scan passes without
weakening detection.

On local Node 25.2.1 (outside the pinned Node 26.13.1 engine), the following passed:

- `pnpm lint` (no errors; 15 pre-existing CSS specificity warnings),
  `pnpm typecheck`, and `pnpm test` (21 files, 210 tests);
- `pnpm test:scripts` (5 tests) and `pnpm test:browser` (1 real-Chrome journey);
- documentation, tracked-data privacy, and 49-package manifest-licence checks; and
- production build plus bundle gate (6 files, 427,185 bytes, no source maps).

Pinned-runtime PR and main-branch CI remain required before completion.

## Review record

A high-reasoning Codex CLI review found release-evidence, project-licence,
single-expiry/PRD, tracked-only documentation, Markdown-reference, credential-case,
bundled-notice, inline-source-map, responsive, reduced-motion, keyboard,
accessibility-name, held-position, and quantity-scaling gaps. Reproducible technical
findings received narrow checks, tests, or documentation corrections.

A separate high-reasoning security review was attempted, inspected the changed
boundaries, and then stopped without a verdict when the external Codex allowance
was exhausted. It is not claimed as a completed review. The direct follow-up
disabled Vite public copying and added high-confidence tracked-content credential
scanning. A clean independent re-review is still unavailable in this session.

## Owner decisions

On 2026-12-05, the repository owner and sponsor approved the MIT project licence,
approved deferring automated multi-expiry cohort reporting from v1, and confirmed
the hand calculations: the Condor result is ₹22 gross minus ₹160 fees, or -₹138
net; the equity result is -₹200 gross minus ₹40 fees, or -₹240 net.

## Proof still pending

- commit, pull request, pinned Node 26.13.1 CI, merge, and main-branch CI;
- a public runnable release and deployed smoke check.

No release, deployment, clean review verdict, or stage completion is claimed yet.
