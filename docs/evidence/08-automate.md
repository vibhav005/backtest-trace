---
status: In progress
last_reviewed: 2026-12-04
---

# 08 — Automate

[Evidence index](index.md)

A pull-request and `main` GitHub Actions workflow has been authored for frozen
dependency installation, lint, type checking, default tests, an explicit Chrome
browser journey, and build on Node 26.13.1.
Third-party actions are pinned to exact commit SHAs and the workflow grants only
read access to repository contents.

The workflow is present in final correction commit
[`b44f089`](https://github.com/vibhav005/backtest-trace/commit/b44f0898eb829f75942bd182405271bd7f608df4).
Its [pull-request run](https://github.com/vibhav005/backtest-trace/actions/runs/46177795545)
passed on the pinned runtime. After [PR #13](https://github.com/vibhav005/backtest-trace/pull/13)
merged as [`0cc4273`](https://github.com/vibhav005/backtest-trace/commit/0cc4273e97689e41b0febca1878d9d7af0e1decb),
the [main-branch run](https://github.com/vibhav005/backtest-trace/actions/runs/46177867947)
also passed. No branch protection, deployment, scheduled maintenance, or
deliberate failure dry run exists, so the Automate gate remains in progress.

The same workflow checked the canonical-data implementation on
[PR #15](https://github.com/vibhav005/backtest-trace/pull/15). Its
[pull-request run](https://github.com/vibhav005/backtest-trace/actions/runs/46370583547)
passed before merge, and the resulting
[`5b6d774`](https://github.com/vibhav005/backtest-trace/commit/5b6d774ec9b992b9906e8b19be76ded9e4bb0b04)
[main-branch run](https://github.com/vibhav005/backtest-trace/actions/runs/46375344167)
also passed on Node 26.13.1.

The workflow also checked the calendar/DTE implementation on
[PR #17](https://github.com/vibhav005/backtest-trace/pull/17). Its
[pull-request run](https://github.com/vibhav005/backtest-trace/actions/runs/46394800776)
passed before merge, and the resulting
[`52c897f`](https://github.com/vibhav005/backtest-trace/commit/52c897f51b2716dbaa717bbebe150bb4c3131326)
[main-branch run](https://github.com/vibhav005/backtest-trace/actions/runs/46395772350)
also passed on Node 26.13.1.

The workflow checked the execution-money implementation on
[PR #19](https://github.com/vibhav005/backtest-trace/pull/19). Its
[pull-request run](https://github.com/vibhav005/backtest-trace/actions/runs/46448630107)
passed before merge, and the resulting
[`03e5b13`](https://github.com/vibhav005/backtest-trace/commit/03e5b13b7e121bd020745684441a642e5d2edb63)
[main-branch run](https://github.com/vibhav005/backtest-trace/actions/runs/46448805583)
also passed on Node 26.13.1.

The workflow checked the Iron Condor entry implementation on
[PR #21](https://github.com/vibhav005/backtest-trace/pull/21). Its
[pull-request run](https://github.com/vibhav005/backtest-trace/actions/runs/46609307906)
passed before merge, and the resulting
[`0d4a701`](https://github.com/vibhav005/backtest-trace/commit/0d4a701bbd6905cca4f4f6d971f40e3690022788)
[main-branch run](https://github.com/vibhav005/backtest-trace/actions/runs/46609489556)
also passed on Node 26.13.1.

The workflow checked the Iron Condor exit implementation on
[PR #23](https://github.com/vibhav005/backtest-trace/pull/23). Its
[pull-request run](https://github.com/vibhav005/backtest-trace/actions/runs/46843939839)
passed before merge, and the resulting
[`58237b8`](https://github.com/vibhav005/backtest-trace/commit/58237b813a10763618c921f0db460eabb17db702)
[main-branch run](https://github.com/vibhav005/backtest-trace/actions/runs/46844908130)
also passed on Node 26.13.1.

The workflow checked the equity EMA implementation on
[PR #25](https://github.com/vibhav005/backtest-trace/pull/25). Its
[pull-request run](https://github.com/vibhav005/backtest-trace/actions/runs/47041068273)
passed before merge, and the resulting
[`1c841d0`](https://github.com/vibhav005/backtest-trace/commit/1c841d0cd8c7b329bb2355eaed9710ae41c1f29d)
[main-branch run](https://github.com/vibhav005/backtest-trace/actions/runs/47076309840)
also passed on Node 26.13.1.

The workflow checked the local import and worker implementation on
[PR #27](https://github.com/vibhav005/backtest-trace/pull/27). Its
[pull-request run](https://github.com/vibhav005/backtest-trace/actions/runs/47093670317)
passed before merge, and the resulting
[`64db49b`](https://github.com/vibhav005/backtest-trace/commit/64db49b2d7c526354cea08ef18915123c6b4d79c)
[main-branch run](https://github.com/vibhav005/backtest-trace/actions/runs/47095552865)
also passed on Node 26.13.1.

The workflow checked local history and audit export on
[PR #29](https://github.com/vibhav005/backtest-trace/pull/29). Its
[pull-request run](https://github.com/vibhav005/backtest-trace/actions/runs/47268097641)
passed before merge. The resulting
[`8974c06`](https://github.com/vibhav005/backtest-trace/commit/8974c062a60826d99be132ff047aeddce10d2a58)
[main-branch run](https://github.com/vibhav005/backtest-trace/actions/runs/47268195047)
first failed a pre-existing Vite watcher assertion; rerunning the unchanged
failed job passed the full gate on Node 26.13.1. Both attempts remain visible.

The workflow checked the investigation desk on
[PR #31](https://github.com/vibhav005/backtest-trace/pull/31). Its
[pull-request run](https://github.com/vibhav005/backtest-trace/actions/runs/47278870794)
passed before merge. The resulting
[`ab2a30c`](https://github.com/vibhav005/backtest-trace/commit/ab2a30c25a86c1e09b4d1b0c3cdd3a35d5b6d1b3)
[main-branch run](https://github.com/vibhav005/backtest-trace/actions/runs/47279512955)
also passed on Node 26.13.1. Both runs verified the installed Chrome runtime and
executed the synthetic import-to-export browser journey in addition to lint,
type checking, 206 default tests, and the production build.

Issue #11 prepares CI to run explicit golden, property, integration,
release-script, documentation, privacy, dependency-licence, Chrome, build, and
bundle/source-map gates. Those commands pass locally, but workflow proof cannot
exist until the branch is pushed and the pinned Node 26.13.1 job runs. See the
[release-quality session](sessions/2026-12-05-release-quality.md).

The prepared workflow passed on both
[PR #34](https://github.com/vibhav005/backtest-trace/pull/34) and its
[main-branch merge commit](https://github.com/vibhav005/backtest-trace/actions/runs/47503270892)
using pinned Node 26.13.1. The main job completed all explicit release-quality
steps in 37 seconds.

## Proof required

- GitHub Actions for tests, type checks, build, documentation links, dependency
  review, and licence/security checks;
- protected main-branch rules and required checks;
- reproducible deployment or release workflow with least-privilege permissions;
- scheduled maintenance only where it has a named owner and useful output; and
- a recorded dry run proving each workflow fails and succeeds as intended.

Automation must not receive broker credentials or download restricted market data.
Pin third-party actions and document update ownership.

**Gate status:** In progress; not passed.
