# 2026-12-05 - Guided Research Workbench

**Status:** Implemented; two review rounds corrected; full local gate passed

## Scope

The investigation desk was understandable to its builders but did not explain
the research journey to a first-time trader. This session redesigns the existing
interface around four evidence checkpoints, adds contextual guidance and field
help, and adds a reopenable five-step first-use tour. No engine behavior,
canonical-data contract, dependency, external service, or live-trading feature
was added.

## Capability and design record

The `ui-ux-pro-max` skill was installed from the upstream
`nextlevelbuilder/ui-ux-pro-max-skill` repository after the initially supplied
repository did not contain that skill. Its research-lab design-system search,
onboarding, progressive-disclosure, modal-focus, React, and pre-delivery rules
informed the implementation. Generated design tokens remain repository evidence;
the production CSS adapts them to the project's existing offline font and
dependency constraints.

Codex wrote static expectations before the UI changes. The focused test failed
because the guidance and tour did not exist, then passed after implementation.
The browser journey was expanded to cover first-open behavior, forward and skip
actions, reopening, focus return, reduced motion, Escape dismissal, accessible
control names, explicit labels, and 390px/375px page containment.

## Corrections found during verification

The first browser pass exposed heading order, an assumptions-grid overflow, and
explicit-label test assumptions. A later mobile result exposed the wide fill
ledger: it is now a named, keyboard-focusable scroll region. Visual inspection
also prompted direct mobile-dialog coverage. The new Escape check exposed a
missing key code in the CDP test helper; the app's native cancel behavior was
already correct, and the helper was corrected.

## Review

A read-only Codex CLI review used `gpt-6.2-astra` at medium reasoning after the
default local `gpt-5.5` configuration proved unsupported. It reported five P2
findings: the sample action could preserve an invalid expiry, preset thresholds
could leak into imported-data runs, equity cost wording implied slippage, smooth
scrolling overrode reduced motion, and tour focus began at the action area.

Regression assertions now prove heading-first tour focus and a sample reset from
modified inputs. The sample action restores its known expiry while leaving both
thresholds blank for explicit user choice, the copy distinguishes option
slippage from equity next-open fills, scrolling follows CSS motion preference,
and every tour step focuses its heading. A clean follow-up review verdict is not
claimed.

The follow-up review found three P2 and one P3 issue: long provenance could be
clipped, coverage guidance did not distinguish equity from options, the sample
shortcut scrolled without moving keyboard focus, and component transitions
overrode reduced motion. The grid now uses shrinkable tracks and wrapping, the
guidance is playbook-specific, focus moves to the prepared expiry field, and a
late reduced-motion override covers new transitions. Browser assertions use a
long synthetic provenance token and check focus and computed motion duration.
No third clean review verdict is claimed.

## Verification boundary

`pnpm check` passes locally: Biome completed with existing specificity warnings,
strict TypeScript passed, 21 Vitest files passed 210 tests, five script tests
passed, documentation/privacy/licence checks passed, the installed-Chrome journey
passed, the production build completed, and the bundle remained within budget.
The browser journey covers 390px and 375px viewports. Independent review, pull
request, pinned Node 26.13.1 CI, and an intended-trader usability walkthrough are
not claimed here until completed. The local shell used Node 25.2.1, below the
repository's pinned release runtime.
